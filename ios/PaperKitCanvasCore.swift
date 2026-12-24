// See PaperKitSupport.swift for the availability rules every PaperKit file follows.
#if canImport(PaperKit) && compiler(>=6.2)
import Foundation
import PaperKit
import PencilKit
import UIKit

/// The live side of `PaperKitView`: owns a `PaperMarkupViewController`, its
/// tool picker and its insertion menu.
@available(iOS 26.0, visionOS 26.0, *)
@MainActor
final class PaperKitCanvasCore: NSObject, PaperKitCanvasBackend {
  private let id: Int
  private var controller: PaperMarkupViewController
  private weak var host: UIView?
  var eventListener: PaperKitEventListener?

  /// The last applied configuration, so only changed keys are applied again.
  private var config: [String: Any] = [:]
  private var background: PaperKitBackground?
  private var isDisposed = false
  private var didReportLayout = false

  private var toolPicker: PKToolPicker?
  private var wantsToolPicker = false
  private var toolItemsConfig: [[String: Any]]?
  private var showsInsertButton = true
  private var insertMenuActions: [[String: Any]] = []
  private weak var insertMenu: UIViewController?

  private var revision = 0
  private var changeThrottle: TimeInterval = 0.032
  private var isChangeEventPending = false
  private var lastPayloads: [String: NSDictionary] = [:]
  /// Selecting a picker item and then its tool passes through states nobody chose.
  private var isSettingTool = false
  private var emitsVisibleFrame = false

  init(id: Int) {
    self.id = id
    controller = PaperMarkupViewController(markup: nil, supportedFeatureSet: .latest)
    super.init()
    controller.delegate = self
  }

  // MARK: Events

  /// Emits only when `payload` differs from the last one of this type: PaperKit
  /// and the tool picker report the same state several times in a row.
  private func emitIfChanged(_ type: String, _ payload: [String: Any]) {
    let dictionary = payload as NSDictionary
    guard lastPayloads[type] != dictionary else { return }
    lastPayloads[type] = dictionary
    emit(type, payload)
  }

  private func emit(_ type: String, _ payload: [String: Any]) {
    guard let eventListener, let json = try? PaperKitJSON.encode(payload) else { return }
    eventListener(type, json)
  }

  /// One event per throttle window, sent at its end, so the state it reports
  /// is current. PaperKit reports a single stroke or drag as many changes.
  private func markupDidChange() {
    revision += 1
    guard !isChangeEventPending, eventListener != nil else { return }
    isChangeEventPending = true
    DispatchQueue.main.asyncAfter(deadline: .now() + changeThrottle) { [weak self] in
      guard let self else { return }
      self.isChangeEventPending = false
      self.emit("markupChange", self.historyPayload())
    }
  }

  private func historyPayload() -> [String: Any] {
    return [
      "revision": revision,
      "canUndo": controller.undoManager?.canUndo ?? false,
      "canRedo": controller.undoManager?.canRedo ?? false,
    ]
  }

  // MARK: Hosting

  func attach(to host: UIView) {
    guard !isDisposed else { return }
    self.host = host
    hostDidMoveToWindow(host)
  }

  func detach(from host: UIView) {
    guard self.host === host else { return }
    removeFromParent()
    self.host = nil
  }

  func hostDidMoveToWindow(_ host: UIView) {
    guard self.host === host, !isDisposed else { return }
    guard host.window != nil else {
      removeFromParent()
      return
    }
    let parent = host.munimNearestViewController
    if controller.parent !== parent || controller.view.superview !== host {
      removeFromParent()
      parent?.addChild(controller)
      controller.view.frame = host.bounds
      controller.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      controller.view.backgroundColor = .clear
      host.addSubview(controller.view)
      controller.didMove(toParent: parent)
    }
    hostDidLayout(host)
    updateToolPicker(takeFocus: config["autoFocus"] as? Bool ?? true)
  }

  func hostDidLayout(_ host: UIView) {
    guard self.host === host, host.bounds.width > 0, host.bounds.height > 0 else { return }
    if controller.markup == nil { controller.markup = PaperMarkup(bounds: defaultBounds()) }
    if !didReportLayout, eventListener != nil {
      didReportLayout = true
      emit("layout", [:])
    }
  }

  private func removeFromParent() {
    guard controller.parent != nil || controller.viewIfLoaded?.superview != nil else { return }
    controller.willMove(toParent: nil)
    controller.view.removeFromSuperview()
    controller.removeFromParent()
  }

  func dispose() {
    guard !isDisposed else { return }
    isDisposed = true
    eventListener = nil
    insertMenu?.dismiss(animated: false)
    releaseToolPicker()
    controller.undoManager?.removeAllActions(withTarget: self)
    removeFromParent()
    controller.delegate = nil
    host = nil
  }

  /// The canvas size when nobody loaded a document: the configured size, else
  /// the background's, else the view's.
  private func defaultBounds() -> CGRect {
    if let size = config["contentSize"] as? [String: Any],
      let width = try? PaperKitCodec.number(size, "width"),
      let height = try? PaperKitCodec.number(size, "height"), width > 0, height > 0
    {
      return CGRect(x: 0, y: 0, width: width, height: height)
    }
    if let background { return background.frame }
    let size = host?.bounds.size ?? .zero
    return CGRect(
      origin: .zero,
      size: size.width > 0 && size.height > 0 ? size : CGSize(width: 768, height: 1024)
    )
  }

  /// The document, created on first use.
  private func currentMarkup() -> PaperMarkup {
    if let markup = controller.markup { return markup }
    let markup = PaperMarkup(bounds: defaultBounds())
    controller.markup = markup
    return markup
  }

  // MARK: Configuration

  func configure(_ next: [String: Any]) throws {
    guard !isDisposed else { return }
    let previous = config
    func changed(_ key: String) -> Bool {
      switch (previous[key], next[key]) {
      case (nil, nil): return false
      case (let old?, let new?): return !(old as AnyObject).isEqual(new)
      default: return true
      }
    }
    // Validate everything that can fail before changing anything.
    let featureSet = changed("featureSet") ? try PaperKitCodec.featureSet(next["featureSet"]) : nil
    let zoomRange = try Self.zoomRange(next["zoomRange"])
    let contentSize = next["contentSize"] as? [String: Any]
    if let contentSize {
      guard try PaperKitCodec.required(contentSize, "width") > 0,
        try PaperKitCodec.required(contentSize, "height") > 0
      else { throw PencilKitHybridError.invalidOptions("contentSize must be positive") }
    }
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      if changed("scroll") { _ = try PaperKitScrollOptions(next["scroll"]) }
      if changed("adornments") { _ = try PaperKitAdornments.parse(next["adornments"], ids: [:]) }
    }
    #endif

    config = next
    // The feature set is fixed at creation, so a new one needs a new
    // controller, which then needs every other setting again.
    let rebuilt = featureSet.map { $0 != controller.supportedFeatureSet } ?? false
    if rebuilt, let featureSet { rebuildController(featureSet) }
    func needs(_ key: String) -> Bool { return rebuilt || changed(key) }

    if needs("editable") { controller.isEditable = next["editable"] as? Bool ?? true }
    if needs("touchMode") {
      controller.directTouchMode = next["touchMode"] as? String == "selection" ? .selection : .drawing
    }
    if needs("pointerTouchMode") {
      controller.indirectPointerTouchMode =
        next["pointerTouchMode"] as? String == "drawing" ? .drawing : .selection
    }
    if needs("touchAutomaticallyDraws"), let flag = next["touchAutomaticallyDraws"] as? Bool {
      controller.directTouchAutomaticallyDraws = flag
    }
    if needs("rulerActive"), let flag = next["rulerActive"] as? Bool {
      controller.isRulerActive = flag
      toolPicker?.isRulerActive = flag
    }
    if needs("zoomRange"), let zoomRange { controller.zoomRange = zoomRange }
    if changed("contentSize"), contentSize != nil, var markup = controller.markup {
      markup.bounds.size = defaultBounds().size
      controller.markup = markup
    }
    if let milliseconds = (next["changeThrottleMs"] as? NSNumber)?.doubleValue, milliseconds.isFinite {
      changeThrottle = min(max(milliseconds, 0), 10_000) / 1000
    }
    emitsVisibleFrame = next["emitsVisibleFrame"] as? Bool ?? false
    applyScrollIndicators(rebuilt: rebuilt, changed: changed("scroll"))
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      if needs("scroll") { try PaperKitScrollOptions(next["scroll"]).apply(to: controller) }
      if needs("adornments") { try applyAdornments(next["adornments"]) }
    }
    #endif

    insertMenuActions = next["insertMenuActions"] as? [[String: Any]] ?? []
    showsInsertButton = next["insertButton"] as? Bool ?? true
    let toolItems = next["toolItems"] as? [[String: Any]]
    if changed("toolItems") {
      toolItemsConfig = toolItems
      releaseToolPicker()
    }
    if changed("toolPickerVisible") {
      wantsToolPicker = next["toolPickerVisible"] as? Bool ?? true
    }
    updateToolPicker(takeFocus: next["autoFocus"] as? Bool ?? true)
  }

  private static func zoomRange(_ raw: Any?) throws -> ClosedRange<CGFloat>? {
    guard let object = raw as? [String: Any] else { return nil }
    let minimum = try PaperKitCodec.number(object, "min") ?? 1
    let maximum = try PaperKitCodec.number(object, "max") ?? max(minimum, 1)
    guard minimum > 0, maximum >= minimum, maximum <= 100 else {
      throw PencilKitHybridError.invalidOptions("zoomRange needs 0 < min <= max <= 100")
    }
    return minimum...maximum
  }

  private func rebuildController(_ featureSet: FeatureSet) {
    let old = controller
    let markup = old.markup
    let tool = old.drawingTool
    let host = self.host
    if let host { detach(from: host) }
    releaseToolPicker()
    old.undoManager?.removeAllActions(withTarget: self)
    old.delegate = nil
    old.contentView = nil
    controller = PaperMarkupViewController(markup: markup, supportedFeatureSet: featureSet)
    controller.delegate = self
    controller.drawingTool = tool
    applyBackgroundView()
    if let host { attach(to: host) }
  }

  /// iOS 26.1-26.x has two scroll indicator switches; iOS 27 replaced them
  /// with `scrollConfiguration`.
  private func applyScrollIndicators(rebuilt: Bool, changed: Bool) {
    #if compiler(>=6.2.1)
    guard rebuilt || changed, !PaperKitSupport.isIOS27FeatureSetAvailable else { return }
    if #available(iOS 26.1, visionOS 26.1, *) {
      let indicators = (config["scroll"] as? [String: Any])?["indicators"] as? String ?? "both"
      controller.showsVerticalScrollIndicator = indicators == "both" || indicators == "vertical"
      controller.showsHorizontalScrollIndicator = indicators == "both" || indicators == "horizontal"
    }
    #endif
  }

  func setBackground(_ options: [String: Any], data: Data?) async throws {
    if let data {
      background = try await Self.decodeBackground(data, options: options)
    } else {
      background = nil
    }
    guard !isDisposed else { return }
    applyBackgroundView()
    // Fit an untouched canvas to the page.
    if let background, config["contentSize"] as? [String: Any] == nil {
      if var markup = controller.markup {
        if markup.contentsRenderFrame.isEmpty {
          markup.bounds = background.frame
          controller.markup = markup
        }
      } else {
        controller.markup = PaperMarkup(bounds: background.frame)
      }
    }
  }

  private nonisolated static func decodeBackground(
    _ data: Data,
    options: [String: Any]
  ) async throws -> PaperKitBackground {
    return try PaperKitBackground(data: data, options: options)
  }

  private func applyBackgroundView() {
    controller.contentView = background.map { PaperKitBackgroundView($0) }
  }

  // MARK: Document

  func setData(_ data: Data) async throws {
    let markup = try await PaperKitQueries.decode(data)
    guard !isDisposed else { return }
    controller.undoManager?.removeAllActions()
    controller.markup = markup
    markupDidChange()
  }

  func getData() async throws -> Data { try await currentMarkup().dataRepresentation() }
  func info() async throws -> [String: Any] { PaperKitQueries.info(currentMarkup()) }
  func indexableContent() async throws -> String? { await currentMarkup().indexableContent }

  func edit(_ json: String, data: Data?) async throws -> [String: Any] {
    let request = try await PaperKitQueries.edit(json, data: data)
    // No awaits from here on: the edit applies to the live document.
    let previous = currentMarkup()
    var markup = previous
    let controller = self.controller
    let ids = try request.apply(to: &markup) { size in
      let visible = controller.contentVisibleFrame
      let area = visible.isEmpty || visible.isInfinite ? previous.bounds : visible
      return controller.suggestedFrameForInserting(
        contentInFrame: PaperKitQueries.centered(size, in: area)
      )
    }
    if markup != previous {
      replaceMarkup(markup, previous: previous, actionName: request.actionName)
    }
    return ["ids": ids]
  }

  /// Replaces the document as one undoable step.
  private func replaceMarkup(_ markup: PaperMarkup, previous: PaperMarkup, actionName: String) {
    controller.markup = markup
    if let undoManager = controller.undoManager {
      undoManager.registerUndo(withTarget: self) { target in
        MainActor.assumeIsolated {
          // Registering while undoing lands on the redo stack.
          target.replaceMarkup(previous, previous: target.currentMarkup(), actionName: actionName)
        }
      }
      undoManager.setActionName(actionName)
    }
    markupDidChange()
  }

  func elements(_ optionsJson: String) async throws -> [String: Any] {
    return try await PaperKitQueries.elements(currentMarkup(), optionsJson: optionsJson)
  }

  func elementImage(id: String) async throws -> Data {
    return try await PaperKitQueries.elementImage(currentMarkup(), id: id)
  }

  private func renderOutput(_ request: PaperKitRenderRequest) async throws
    -> PaperKitRenderRequest.Output
  {
    return try await PaperKitQueries.render(currentMarkup(), background: background, request: request)
  }

  private func renderRequest(_ json: String) throws -> PaperKitRenderRequest {
    return try PaperKitRenderRequest(
      json,
      viewIsDark: controller.traitCollection.userInterfaceStyle == .dark
    )
  }

  func render(_ optionsJson: String) async throws -> Data {
    return try await renderOutput(try renderRequest(optionsJson)).data
  }

  func renderToFile(_ optionsJson: String) async throws -> [String: Any] {
    let request = try renderRequest(optionsJson)
    return try request.encodeFile(await renderOutput(request))
  }

  func undo() throws -> Bool {
    guard let undoManager = controller.undoManager, undoManager.canUndo else { return false }
    undoManager.undo()
    return true
  }

  func redo() throws -> Bool {
    guard let undoManager = controller.undoManager, undoManager.canRedo else { return false }
    undoManager.redo()
    return true
  }

  func history() throws -> [String: Any] { historyPayload() }

  // MARK: Selection

  private var hasSelection: Bool {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) { return !controller.selection.isEmpty }
    #endif
    let frame = controller.selectedMarkup.contentsRenderFrame
    return !frame.isNull && !frame.isEmpty
  }

  func selectedMarkup() async throws -> Data? {
    guard hasSelection else { return nil }
    return try await controller.selectedMarkup.dataRepresentation()
  }

  func selection() throws -> [String: Any] {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      return ["ids": controller.selection.map(PaperKitElementCodec.encodeID).sorted()]
    }
    #endif
    throw PaperKitError.unsupported("PaperKit selection by element id", 27)
  }

  func setSelection(_ ids: [String]) throws {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      controller.selection = Set(try ids.map(PaperKitElementCodec.decodeID))
      return
    }
    #endif
    throw PaperKitError.unsupported("PaperKit selection by element id", 27)
  }

  // MARK: Tools

  func setTool(_ tool: [String: Any]) throws {
    let next = try PencilKitNativeView.makeTool(tool)
    isSettingTool = true
    defer {
      isSettingTool = false
      if let toolPicker { emitToolChange(toolPicker) } else { emitToolChange(next) }
    }
    if let toolPicker {
      let items = toolPicker.toolItems
      let identifier = tool["itemIdentifier"] as? String
      if let item = items.first(where: { $0.identifier == identifier })
        ?? PencilKitNativeView.toolItem(matching: next, in: items)
      {
        toolPicker.selectedToolItem = item
      }
      toolPicker.selectedTool = next
    }
    controller.drawingTool = next
  }

  private func emitToolChange(_ tool: PKTool) {
    emitIfChanged("toolChange", ["tool": PencilKitNativeView.toolPayload(tool)])
  }

  private func emitToolChange(_ toolPicker: PKToolPicker) {
    let item = toolPicker.selectedToolItem
    var payload: [String: Any] = [
      "itemIdentifier": item.identifier,
      "itemType": PencilKitNativeView.toolItemType(item),
    ]
    if let tool = item.tool { payload["tool"] = PencilKitNativeView.toolPayload(tool) }
    emitIfChanged("toolChange", payload)
  }

  func tool() throws -> [String: Any] {
    return PencilKitNativeView.toolPayload(controller.drawingTool)
  }

  func setToolPickerVisible(_ visible: Bool) throws {
    wantsToolPicker = visible
    updateToolPicker(takeFocus: true)
  }

  private func updateToolPicker(takeFocus: Bool) {
    guard wantsToolPicker, !isDisposed, controller.isEditable, controller.viewIfLoaded?.window != nil
    else {
      controller.pencilKitResponderState.toolPickerVisibility = .hidden
      return
    }
    let isNew = toolPicker == nil
    let picker = toolPicker ?? makeToolPicker()
    picker.accessoryItem = showsInsertButton ? makeInsertButton() : nil
    let state = controller.pencilKitResponderState
    let wasVisible = !isNew && state.toolPickerVisibility == .visible
    state.activeToolPicker = picker
    state.toolPickerVisibility = .visible
    // Taking focus on every pass would steal it from text inputs.
    if takeFocus, !wasVisible, !PencilKitNativeView.isTextInputFocused(in: host?.window) {
      controller.becomeFirstResponder()
    }
  }

  private func makeToolPicker() -> PKToolPicker {
    let items = toolItemsConfig.map(PencilKitNativeView.makeToolPickerItems) ?? []
    let picker = items.isEmpty ? PKToolPicker() : PKToolPicker(toolItems: items)
    picker.colorMaximumLinearExposure = controller.supportedFeatureSet.colorMaximumLinearExposure
    picker.addObserver(controller)
    picker.addObserver(self)
    toolPicker = picker
    return picker
  }

  private func releaseToolPicker() {
    controller.pencilKitResponderState.toolPickerVisibility = .hidden
    controller.pencilKitResponderState.activeToolPicker = nil
    toolPicker?.removeObserver(controller)
    toolPicker?.removeObserver(self)
    toolPicker = nil
  }

  // MARK: Insert menu

  private func makeInsertButton() -> UIBarButtonItem {
    let item = UIBarButtonItem(systemItem: .add)
    item.primaryAction = UIAction(image: UIImage(systemName: "plus")) { [weak self, weak item] _ in
      guard let self, let item else { return }
      self.presentInsertMenu { $0.barButtonItem = item }
    }
    return item
  }

  func showInsertMenu(_ options: [String: Any]) throws {
    guard let host, host.window != nil else {
      throw PencilKitHybridError.invalidOptions("the view is not on screen")
    }
    let source = try PaperKitCodec.rect(options["sourceRect"], "sourceRect")
      ?? CGRect(x: host.bounds.midX, y: host.bounds.midY, width: 1, height: 1)
    presentInsertMenu {
      $0.sourceView = host
      $0.sourceRect = source
    }
  }

  func dismissInsertMenu() throws { insertMenu?.dismiss(animated: true) }

  private func presentInsertMenu(_ anchor: (UIPopoverPresentationController) -> Void) {
    guard insertMenu == nil, let presenter = host?.munimNearestViewController else { return }
    let actions: [UIMenuElement] = insertMenuActions.compactMap { action in
      guard let id = action["id"] as? String, let title = action["title"] as? String else { return nil }
      let image = (action["systemImage"] as? String).flatMap { UIImage(systemName: $0) }
      return UIAction(title: title, image: image) { [weak self] _ in
        self?.insertMenu?.dismiss(animated: true)
        self?.emit("insertMenuAction", ["id": id])
      }
    }
    let menu = MarkupEditViewController(
      supportedFeatureSet: controller.supportedFeatureSet,
      additionalActions: actions
    )
    menu.delegate = controller
    menu.modalPresentationStyle = .popover
    if let popover = menu.popoverPresentationController { anchor(popover) }
    insertMenu = menu
    presenter.present(menu, animated: true)
  }

  // MARK: Viewport

  func viewport() throws -> [String: Any] {
    var result: [String: Any] = ["visibleFrame": PaperKitCodec.encode(controller.contentVisibleFrame)]
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      result["zoomScale"] = controller.scrollConfiguration.zoomScale
    }
    #endif
    return result
  }

  func setViewport(_ viewport: [String: Any]) throws {
    let frame = try PaperKitCodec.rect(viewport["visibleFrame"], "visibleFrame")
    if let scale = try PaperKitCodec.number(viewport, "zoomScale") {
      #if compiler(>=6.4)
      if #available(iOS 27.0, visionOS 27.0, *) {
        let range = controller.zoomRange
        controller.scrollConfiguration.zoomScale = min(max(scale, range.lowerBound), range.upperBound)
      } else {
        throw PaperKitError.unsupported("PaperKit zoomScale", 27)
      }
      #else
      _ = scale
      throw PaperKitError.unsupported("PaperKit zoomScale", 27)
      #endif
    }
    if let frame, !frame.isEmpty {
      controller.setContentVisibleFrame(frame, animated: viewport["animated"] as? Bool ?? false)
    }
  }

  func suggestedFrame(for options: [String: Any]) throws -> [String: Any] {
    guard let rect = try PaperKitCodec.rect(options["frame"], "frame") else {
      throw PencilKitHybridError.invalidOptions("frame is required")
    }
    return PaperKitCodec.encode(controller.suggestedFrameForInserting(contentInFrame: rect))
  }

  // MARK: Adornments

  /// JS ids are any string; PaperKit's are UUIDs.
  private var adornmentIDs: [String: UUID] = [:]
  /// Drag limits by adornment, in canvas coordinates.
  private var adornmentBounds: [UUID: CGRect] = [:]

  private func adornmentName(_ uuid: UUID) -> String {
    return adornmentIDs.first { $0.value == uuid }?.key ?? uuid.uuidString
  }

  func adornmentFrame(id: String) throws -> [String: Any]? {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      return adornmentIDs[id].flatMap { controller.adornmentFrame(for: $0) }.map {
        PaperKitCodec.encode($0)
      }
    }
    #endif
    throw PaperKitError.unsupported("PaperKit adornments", 27)
  }

  #if compiler(>=6.4)
  @available(iOS 27.0, visionOS 27.0, *)
  private func applyAdornments(_ raw: Any?) throws {
    let parsed = try PaperKitAdornments.parse(raw, ids: adornmentIDs)
    adornmentIDs = Dictionary(parsed.map { ($0.name, $0.adornment.id) }) { $1 }
    adornmentBounds = Dictionary(
      parsed.compactMap { item in item.dragBounds.map { (item.adornment.id, $0) } }
    ) { $1 }
    controller.adornments = parsed.map(\.adornment)
  }
  #endif
}

// MARK: - PaperKit and tool picker callbacks

@available(iOS 26.0, visionOS 26.0, *)
extension PaperKitCanvasCore: @preconcurrency PaperMarkupViewController.Delegate {
  func paperMarkupViewControllerDidChangeMarkup(_ controller: PaperMarkupViewController) {
    markupDidChange()
  }

  func paperMarkupViewControllerDidChangeSelection(_ controller: PaperMarkupViewController) {
    guard eventListener != nil else { return }
    var payload: [String: Any] = ["hasSelection": hasSelection]
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      payload["ids"] = controller.selection.map(PaperKitElementCodec.encodeID).sorted()
    }
    #endif
    emit("selectionChange", payload)
  }

  func paperMarkupViewControllerDidBeginDrawing(_ controller: PaperMarkupViewController) {
    emit("drawingBegin", [:])
  }

  func paperMarkupViewControllerDidChangeContentVisibleFrame(_ controller: PaperMarkupViewController) {
    guard emitsVisibleFrame, let viewport = try? viewport() else { return }
    emitIfChanged("viewportChange", viewport)
  }

  #if compiler(>=6.4)
  @available(iOS 27.0, visionOS 27.0, *)
  func paperMarkupViewController(
    _ controller: PaperMarkupViewController,
    didTapAdornmentWithID id: UUID
  ) {
    emit("adornmentPress", ["id": adornmentName(id)])
  }

  @available(iOS 27.0, visionOS 27.0, *)
  func paperMarkupViewController(
    _ controller: PaperMarkupViewController,
    willUpdateAdornmentWithID id: UUID,
    toProposedAnchor proposedAnchor: MarkupAdornment.Anchor
  ) -> MarkupAdornment.Anchor? {
    guard let bounds = adornmentBounds[id],
      let location = proposedAnchor.location(in: currentMarkup())
    else { return proposedAnchor }
    return .canvas(
      location: CGPoint(
        x: min(max(location.x, bounds.minX), bounds.maxX),
        y: min(max(location.y, bounds.minY), bounds.maxY)
      )
    )
  }

  @available(iOS 27.0, visionOS 27.0, *)
  func paperMarkupViewController(
    _ controller: PaperMarkupViewController,
    didUpdateAdornmentWithID id: UUID,
    toAnchor anchor: MarkupAdornment.Anchor
  ) {
    guard let location = anchor.location(in: currentMarkup()) else { return }
    emit("adornmentMove", ["id": adornmentName(id), "location": PaperKitCodec.encode(location)])
  }
  #endif
}

@available(iOS 26.0, visionOS 26.0, *)
extension PaperKitCanvasCore: PKToolPickerObserver {
  func toolPickerSelectedToolItemDidChange(_ toolPicker: PKToolPicker) {
    if !isSettingTool { emitToolChange(toolPicker) }
  }

  func toolPickerVisibilityDidChange(_ toolPicker: PKToolPicker) {
    emitIfChanged("toolPickerVisibilityChange", ["visible": toolPicker.isVisible])
  }
}

// MARK: - iOS 27 configuration values

#if compiler(>=6.4)
/// `scroll` in the configuration. Missing keys keep PaperKit's defaults.
@available(iOS 27.0, visionOS 27.0, *)
@MainActor
private struct PaperKitScrollOptions {
  typealias Configuration = PaperMarkupViewController.ScrollConfiguration

  private let object: [String: Any]
  private let indicators: Configuration.Axis?
  private let bounces: Configuration.Axis?
  private let alwaysBounces: Configuration.Axis?
  private let contentInset: UIEdgeInsets?
  private let verticalIndicatorInsets: UIEdgeInsets?
  private let horizontalIndicatorInsets: UIEdgeInsets?
  private let adjustment: UIScrollView.ContentInsetAdjustmentBehavior?

  init(_ raw: Any?) throws {
    object = raw as? [String: Any] ?? [:]
    indicators = try Self.axis(object, "indicators")
    bounces = try Self.axis(object, "bounces")
    alwaysBounces = try Self.axis(object, "alwaysBounces")
    contentInset = try Self.insets(object, "contentInset")
    verticalIndicatorInsets = try Self.insets(object, "verticalIndicatorInsets")
    horizontalIndicatorInsets = try Self.insets(object, "horizontalIndicatorInsets")
    adjustment = try PaperKitCodec.names(
      (object["contentInsetAdjustment"] as? String).map { [$0] },
      "contentInsetAdjustment",
      in: [
        ("automatic", UIScrollView.ContentInsetAdjustmentBehavior.automatic),
        ("scrollableAxes", .scrollableAxes), ("never", .never), ("always", .always),
      ]
    )?.first
  }

  func apply(to controller: PaperMarkupViewController) {
    let scroll = controller.scrollConfiguration
    if let indicators { scroll.visibleScrollIndicators = indicators }
    if let bounces { scroll.bounces = bounces }
    if let alwaysBounces { scroll.alwaysBounces = alwaysBounces }
    if let contentInset { scroll.contentInset = contentInset }
    if let verticalIndicatorInsets { scroll.verticalScrollIndicatorInsets = verticalIndicatorInsets }
    if let horizontalIndicatorInsets {
      scroll.horizontalScrollIndicatorInsets = horizontalIndicatorInsets
    }
    if let adjustment { scroll.contentInsetAdjustmentBehavior = adjustment }
    if let flag = object["bouncesZoom"] as? Bool { scroll.bouncesZoom = flag }
    if let flag = object["enabled"] as? Bool { scroll.isScrollEnabled = flag }
    if let flag = object["directionalLock"] as? Bool { scroll.isDirectionalLockEnabled = flag }
    if let flag = object["scrollsToTop"] as? Bool { scroll.scrollsToTop = flag }
  }

  private static func axis(_ object: [String: Any], _ key: String) throws -> Configuration.Axis? {
    guard let raw = object[key], !(raw is NSNull) else { return nil }
    switch raw as? String {
    case "none": return []
    case "horizontal": return .horizontal
    case "vertical": return .vertical
    case "both": return .both
    default:
      throw PencilKitHybridError.invalidOptions("\(key) must be none, horizontal, vertical or both")
    }
  }

  private static func insets(_ object: [String: Any], _ key: String) throws -> UIEdgeInsets? {
    guard let raw = object[key] as? [String: Any] else { return nil }
    return UIEdgeInsets(
      top: try PaperKitCodec.number(raw, "top") ?? 0,
      left: try PaperKitCodec.number(raw, "left") ?? 0,
      bottom: try PaperKitCodec.number(raw, "bottom") ?? 0,
      right: try PaperKitCodec.number(raw, "right") ?? 0
    )
  }
}

@available(iOS 27.0, visionOS 27.0, *)
private enum PaperKitAdornments {
  struct Item {
    let name: String
    let adornment: MarkupAdornment
    let dragBounds: CGRect?
  }

  /// - Parameter ids: UUIDs already given to these names, so an update moves
  ///   an adornment instead of replacing it.
  static func parse(_ raw: Any?, ids: [String: UUID]) throws -> [Item] {
    guard let raw, !(raw is NSNull) else { return [] }
    guard let list = raw as? [[String: Any]] else {
      throw PencilKitHybridError.invalidOptions("adornments must be an array")
    }
    return try list.map { object in
      guard let name = object["id"] as? String, !name.isEmpty,
        let location = try PaperKitCodec.point(object["location"], "location")
      else {
        throw PencilKitHybridError.invalidOptions("every adornment needs an id and a location")
      }
      let anchor = try PaperKitCodec.point(object["alignmentAnchor"], "alignmentAnchor") ?? .zero
      var image = MarkupAdornment.ImageConfiguration.default
      if let symbol = object["systemImage"] as? String {
        let tint = (object["tintColor"] as? String).flatMap(UIColor.pencilKitCSSColor)
        var size: CGSize?
        if let raw = object["size"] as? [String: Any] {
          size = CGSize(
            width: try PaperKitCodec.required(raw, "width"),
            height: try PaperKitCodec.required(raw, "height")
          )
        }
        image = .systemImage(symbol, tint: tint ?? .tintColor, size: size, alignmentAnchor: anchor)
      } else if let base64 = object["imageBase64"] as? String {
        let data = try PencilKitDataValidator.decodeBase64(base64, fieldName: "imageBase64")
        image = .image(try PencilKitDataValidator.image(from: data), alignmentAnchor: anchor)
      }
      return Item(
        name: name,
        adornment: MarkupAdornment(
          id: ids[name] ?? UUID(uuidString: name) ?? UUID(),
          anchor: .canvas(location: location),
          imageConfiguration: image,
          dragRegion: object["draggable"] as? Bool == true ? .canvas : .fixed,
          scalesWithZoom: object["scalesWithZoom"] as? Bool ?? false
        ),
        dragBounds: try PaperKitCodec.rect(object["dragBounds"], "dragBounds")
      )
    }
  }
}
#endif

extension UIView {
  /// The view controller that manages this view's subtree.
  fileprivate var munimNearestViewController: UIViewController? {
    var responder: UIResponder? = next
    while let current = responder {
      if let controller = current as? UIViewController { return controller }
      responder = current.next
    }
    return nil
  }
}
#endif
