import Foundation
import NitroModules
import PencilKit
import React
import UIKit

// PaperKit needs iOS 26 at runtime and the iOS 26 SDK at build time; the pod
// supports iOS 17.5 and Xcode 16. So:
//
// - This file never imports PaperKit. It talks to it through the two backend
//   protocols below, whose fallback implementations throw.
// - Every file that does import PaperKit is wrapped in
//   `#if canImport(PaperKit) && compiler(>=6.2)` and every declaration in it is
//   `@available(iOS 26.0, visionOS 26.0, *)`. That makes each PaperKit symbol
//   a weak import, and the linker then loads PaperKit.framework weakly.

enum PaperKitSupport {
  static var isAvailable: Bool {
    #if canImport(PaperKit) && compiler(>=6.2)
    if #available(iOS 26.0, visionOS 26.0, *) { return true }
    #endif
    return false
  }

  /// Element access, adornments, selection by id and scroll configuration.
  static var isIOS27FeatureSetAvailable: Bool {
    #if canImport(PaperKit) && compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) { return true }
    #endif
    return false
  }

  static func capabilities() -> [String: Any] {
    let elements = isIOS27FeatureSetAvailable
    var result: [String: Any] = [
      "supported": isAvailable,
      "minimumIOSVersion": "26.0",
      "elements": elements,
      "adornments": elements,
      "selectionIds": elements,
      "scrollConfiguration": elements,
      "features": [String](),
      "shapes": [String](),
      "inks": [String](),
      "lineMarkers": [String](),
      "maxDataBytes": PencilKitImportLimits.maxArchiveBytes,
    ]
    #if canImport(PaperKit) && compiler(>=6.2)
    if #available(iOS 26.0, visionOS 26.0, *) {
      result.merge(PaperKitCodec.encodeLatestFeatureSet()) { $1 }
    }
    #endif
    return result
  }

  @MainActor static func makeDocument() -> any PaperKitMarkupBackend {
    #if canImport(PaperKit) && compiler(>=6.2)
    if #available(iOS 26.0, visionOS 26.0, *) { return PaperKitDocumentCore() }
    #endif
    return UnsupportedPaperKitBackend()
  }

  @MainActor static func makeCanvas(id: Int) -> any PaperKitCanvasBackend {
    #if canImport(PaperKit) && compiler(>=6.2)
    if #available(iOS 26.0, visionOS 26.0, *) { return PaperKitCanvasCore(id: id) }
    #endif
    return UnsupportedPaperKitBackend()
  }
}

enum PaperKitError: LocalizedError, CustomStringConvertible {
  case unsupported(String, Int)
  case invalidMarkup(String)
  case elementNotFound(String)
  case insertionRefused(String)

  var errorDescription: String? { description }

  /// Nitro rejects with the error's description, so this is what JS sees.
  var description: String {
    switch self {
    case .unsupported(let feature, let version):
      return "\(feature) requires iOS \(version) or later and an app built with the iOS \(version) SDK "
        + "(Xcode \(version))"
    case .invalidMarkup(let reason):
      return "Invalid PaperKit markup: \(reason)"
    case .elementNotFound(let id):
      return "PaperKit element not found: \(id)"
    case .insertionRefused(let type):
      return "PaperKit did not accept the \(type) element on this OS version"
    }
  }
}

typealias PaperKitEventListener = (_ type: String, _ payloadJson: String) -> Void

/// Operations shared by headless documents and live canvases.
@MainActor
protocol PaperKitMarkupBackend: AnyObject {
  func setData(_ data: Data) async throws
  func getData() async throws -> Data
  func info() async throws -> [String: Any]
  func indexableContent() async throws -> String?
  func edit(_ json: String, data: Data?) async throws -> [String: Any]
  func elements(_ optionsJson: String) async throws -> [String: Any]
  func elementImage(id: String) async throws -> Data
  func render(_ optionsJson: String) async throws -> Data
  func renderToFile(_ optionsJson: String) async throws -> [String: Any]
}

@MainActor
protocol PaperKitCanvasBackend: PaperKitMarkupBackend {
  var eventListener: PaperKitEventListener? { get set }
  func configure(_ config: [String: Any]) throws
  func setBackground(_ options: [String: Any], data: Data?) async throws
  func attach(to host: UIView)
  func detach(from host: UIView)
  func hostDidMoveToWindow(_ host: UIView)
  func hostDidLayout(_ host: UIView)
  func dispose()
  func undo() throws -> Bool
  func redo() throws -> Bool
  func history() throws -> [String: Any]
  func selectedMarkup() async throws -> Data?
  func selection() throws -> [String: Any]
  func setSelection(_ ids: [String]) throws
  func setTool(_ tool: [String: Any]) throws
  func tool() throws -> [String: Any]
  func setToolPickerVisible(_ visible: Bool) throws
  func showInsertMenu(_ options: [String: Any]) throws
  func dismissInsertMenu() throws
  func viewport() throws -> [String: Any]
  func setViewport(_ viewport: [String: Any]) throws
  func suggestedFrame(for options: [String: Any]) throws -> [String: Any]
  func adornmentFrame(id: String) throws -> [String: Any]?
}

/// Stands in for PaperKit where it does not exist: every call throws.
final class UnsupportedPaperKitBackend: PaperKitCanvasBackend {
  var eventListener: PaperKitEventListener?
  private var unsupported: PaperKitError { .unsupported("PaperKit", 26) }

  func setData(_ data: Data) async throws { throw unsupported }
  func getData() async throws -> Data { throw unsupported }
  func info() async throws -> [String: Any] { throw unsupported }
  func indexableContent() async throws -> String? { throw unsupported }
  func edit(_ json: String, data: Data?) async throws -> [String: Any] { throw unsupported }
  func elements(_ optionsJson: String) async throws -> [String: Any] { throw unsupported }
  func elementImage(id: String) async throws -> Data { throw unsupported }
  func render(_ optionsJson: String) async throws -> Data { throw unsupported }
  func renderToFile(_ optionsJson: String) async throws -> [String: Any] { throw unsupported }
  func configure(_ config: [String: Any]) throws { throw unsupported }
  func setBackground(_ options: [String: Any], data: Data?) async throws { throw unsupported }
  func attach(to host: UIView) {}
  func detach(from host: UIView) {}
  func hostDidMoveToWindow(_ host: UIView) {}
  func hostDidLayout(_ host: UIView) {}
  func dispose() {}
  func undo() throws -> Bool { throw unsupported }
  func redo() throws -> Bool { throw unsupported }
  func history() throws -> [String: Any] { throw unsupported }
  func selectedMarkup() async throws -> Data? { throw unsupported }
  func selection() throws -> [String: Any] { throw unsupported }
  func setSelection(_ ids: [String]) throws { throw unsupported }
  func setTool(_ tool: [String: Any]) throws { throw unsupported }
  func tool() throws -> [String: Any] { throw unsupported }
  func setToolPickerVisible(_ visible: Bool) throws { throw unsupported }
  func showInsertMenu(_ options: [String: Any]) throws { throw unsupported }
  func dismissInsertMenu() throws { throw unsupported }
  func viewport() throws -> [String: Any] { throw unsupported }
  func setViewport(_ viewport: [String: Any]) throws { throw unsupported }
  func suggestedFrame(for options: [String: Any]) throws -> [String: Any] { throw unsupported }
  func adornmentFrame(id: String) throws -> [String: Any]? { throw unsupported }
}

enum PaperKitJSON {
  static func parse(
    _ json: String,
    fieldName: String,
    maxCollectionEntries: Int = PencilKitImportLimits.maxJSONCollectionEntries
  ) throws -> [String: Any] {
    if json.isEmpty { return [:] }
    return try PencilKitJSONValidator.parseObject(
      json,
      fieldName: fieldName,
      maxCollectionEntries: maxCollectionEntries
    )
  }

  static func encode(_ object: [String: Any]) throws -> String {
    let data = try JSONSerialization.data(withJSONObject: object, options: [])
    return String(decoding: data, as: UTF8.self)
  }

  /// A JS-owned buffer is only valid on the JS thread, so it is copied there.
  static func copy(_ buffer: ArrayBuffer?) throws -> Data? {
    guard let buffer else { return nil }
    guard buffer.size <= PencilKitImportLimits.maxArchiveBytes else {
      throw PencilKitHybridError.inputTooLarge("data", PencilKitImportLimits.maxArchiveBytes)
    }
    return buffer.toData(copyIfNeeded: true)
  }
}

/// Holds a backend that must be created, used and released on the main thread,
/// while the HybridObject around it lives on the JS thread.
final class PaperKitBackendBox<Backend>: @unchecked Sendable {
  private let make: @MainActor () -> Backend
  nonisolated(unsafe) private var storage: AnyObject?

  init(_ make: @escaping @MainActor () -> Backend) {
    self.make = make
  }

  @MainActor var value: Backend {
    if let storage { return storage as! Backend }
    let backend = make()
    storage = backend as AnyObject
    return backend
  }

  deinit {
    // The last JS reference goes away on the JS or GC thread; view controllers
    // must be released on main.
    var retained: Unmanaged<AnyObject>?
    if let storage { retained = Unmanaged.passRetained(storage) }
    storage = nil
    if let retained {
      nonisolated(unsafe) let object = retained
      DispatchQueue.main.async { object.release() }
    }
  }
}

final class HybridPaperKitDocument: HybridPaperKitDocumentSpec {
  private let box = PaperKitBackendBox<any PaperKitMarkupBackend> { PaperKitSupport.makeDocument() }

  func setData(data: ArrayBuffer) throws -> Promise<Void> {
    let bytes = try PaperKitJSON.copy(data) ?? Data()
    return Promise.async { [box] in try await box.value.setData(bytes) }
  }

  func getData() throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in try ArrayBuffer.copy(data: await box.value.getData()) }
  }

  func getInfo() throws -> Promise<String> {
    return Promise.async { [box] in try PaperKitJSON.encode(await box.value.info()) }
  }

  func getIndexableContent() throws -> Promise<String?> {
    return Promise.async { [box] in try await box.value.indexableContent() }
  }

  func edit(editJson: String, data: ArrayBuffer?) throws -> Promise<String> {
    let bytes = try PaperKitJSON.copy(data)
    return Promise.async { [box] in
      try PaperKitJSON.encode(await box.value.edit(editJson, data: bytes))
    }
  }

  func getElements(optionsJson: String) throws -> Promise<String> {
    return Promise.async { [box] in try PaperKitJSON.encode(await box.value.elements(optionsJson)) }
  }

  func getElementImage(elementId: String) throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in
      try ArrayBuffer.copy(data: await box.value.elementImage(id: elementId))
    }
  }

  func render(optionsJson: String) throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in try ArrayBuffer.copy(data: await box.value.render(optionsJson)) }
  }

  func renderToFile(optionsJson: String) throws -> Promise<String> {
    return Promise.async { [box] in
      try PaperKitJSON.encode(await box.value.renderToFile(optionsJson))
    }
  }
}

final class HybridPaperKitCanvas: HybridPaperKitCanvasSpec {
  private let id = PaperKitCanvasRegistry.nextId()
  private let box: PaperKitBackendBox<any PaperKitCanvasBackend>

  override init() {
    let id = self.id
    box = PaperKitBackendBox { PaperKitSupport.makeCanvas(id: id) }
    super.init()
    PaperKitCanvasRegistry.register(box, id: id)
  }

  deinit {
    PaperKitCanvasRegistry.unregister(id: id)
  }

  var canvasId: Double { return Double(id) }

  func configure(configJson: String) throws -> Promise<Void> {
    return Promise.async { [box] in
      let config = try PaperKitJSON.parse(configJson, fieldName: "configJson")
      try await MainActor.run { try box.value.configure(config) }
    }
  }

  func setBackground(optionsJson: String, data: ArrayBuffer?) throws -> Promise<Void> {
    let bytes = try PaperKitJSON.copy(data)
    return Promise.async { [box] in
      let options = try PaperKitJSON.parse(optionsJson, fieldName: "optionsJson")
      try await box.value.setBackground(options, data: bytes)
    }
  }

  func setEventListener(listener: @escaping (_ type: String, _ payloadJson: String) -> Void) throws {
    onMain { $0.eventListener = listener }
  }

  func teardown() throws {
    onMain { $0.dispose() }
  }

  func setData(data: ArrayBuffer) throws -> Promise<Void> {
    let bytes = try PaperKitJSON.copy(data) ?? Data()
    return Promise.async { [box] in try await box.value.setData(bytes) }
  }

  func getData() throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in try ArrayBuffer.copy(data: await box.value.getData()) }
  }

  func getInfo() throws -> Promise<String> {
    return Promise.async { [box] in try PaperKitJSON.encode(await box.value.info()) }
  }

  func getIndexableContent() throws -> Promise<String?> {
    return Promise.async { [box] in try await box.value.indexableContent() }
  }

  func edit(editJson: String, data: ArrayBuffer?) throws -> Promise<String> {
    let bytes = try PaperKitJSON.copy(data)
    return Promise.async { [box] in
      try PaperKitJSON.encode(await box.value.edit(editJson, data: bytes))
    }
  }

  func getElements(optionsJson: String) throws -> Promise<String> {
    return Promise.async { [box] in try PaperKitJSON.encode(await box.value.elements(optionsJson)) }
  }

  func getElementImage(elementId: String) throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in
      try ArrayBuffer.copy(data: await box.value.elementImage(id: elementId))
    }
  }

  func render(optionsJson: String) throws -> Promise<ArrayBuffer> {
    return Promise.async { [box] in try ArrayBuffer.copy(data: await box.value.render(optionsJson)) }
  }

  func renderToFile(optionsJson: String) throws -> Promise<String> {
    return Promise.async { [box] in
      try PaperKitJSON.encode(await box.value.renderToFile(optionsJson))
    }
  }

  func undo() throws -> Promise<Bool> {
    return Promise.async { [box] in try await MainActor.run { try box.value.undo() } }
  }

  func redo() throws -> Promise<Bool> {
    return Promise.async { [box] in try await MainActor.run { try box.value.redo() } }
  }

  func getHistory() throws -> Promise<String> {
    return onMainJSON { try $0.history() }
  }

  func getSelectedMarkup() throws -> Promise<ArrayBuffer?> {
    return Promise.async { [box] in
      guard let data = try await box.value.selectedMarkup() else { return nil }
      return try ArrayBuffer.copy(data: data)
    }
  }

  func getSelection() throws -> Promise<String> {
    return onMainJSON { try $0.selection() }
  }

  func setSelection(selectionJson: String) throws -> Promise<Void> {
    return Promise.async { [box] in
      let object = try PaperKitJSON.parse(selectionJson, fieldName: "selectionJson")
      guard let ids = object["ids"] as? [String] else {
        throw PencilKitHybridError.invalidOptions("ids must be an array of element ids")
      }
      try await MainActor.run { try box.value.setSelection(ids) }
    }
  }

  func setTool(toolJson: String) throws -> Promise<Void> {
    return Promise.async { [box] in
      let object = try PaperKitJSON.parse(toolJson, fieldName: "toolJson")
      try await MainActor.run { try box.value.setTool(object) }
    }
  }

  func getTool() throws -> Promise<String> {
    return onMainJSON { try $0.tool() }
  }

  func setToolPickerVisible(visible: Bool) throws -> Promise<Void> {
    return Promise.async { [box] in
      try await MainActor.run { try box.value.setToolPickerVisible(visible) }
    }
  }

  func showInsertMenu(optionsJson: String) throws -> Promise<Void> {
    return Promise.async { [box] in
      let options = try PaperKitJSON.parse(optionsJson, fieldName: "optionsJson")
      try await MainActor.run { try box.value.showInsertMenu(options) }
    }
  }

  func dismissInsertMenu() throws -> Promise<Void> {
    return Promise.async { [box] in try await MainActor.run { try box.value.dismissInsertMenu() } }
  }

  func getViewport() throws -> Promise<String> {
    return onMainJSON { try $0.viewport() }
  }

  func setViewport(viewportJson: String) throws -> Promise<Void> {
    return Promise.async { [box] in
      let object = try PaperKitJSON.parse(viewportJson, fieldName: "viewportJson")
      try await MainActor.run { try box.value.setViewport(object) }
    }
  }

  func getSuggestedFrame(frameJson: String) throws -> Promise<String> {
    return onMainJSON {
      try $0.suggestedFrame(for: try PaperKitJSON.parse(frameJson, fieldName: "frameJson"))
    }
  }

  func getAdornmentFrame(adornmentId: String) throws -> Promise<String?> {
    return Promise.async { [box] in
      try await MainActor.run {
        try box.value.adornmentFrame(id: adornmentId).map(PaperKitJSON.encode)
      }
    }
  }

  private func onMain(_ body: @escaping @MainActor (any PaperKitCanvasBackend) -> Void) {
    let box = self.box
    DispatchQueue.main.async { MainActor.assumeIsolated { body(box.value) } }
  }

  private func onMainJSON(
    _ body: @escaping @MainActor (any PaperKitCanvasBackend) throws -> [String: Any]
  ) -> Promise<String> {
    let box = self.box
    return Promise.async {
      try await MainActor.run { try PaperKitJSON.encode(try body(box.value)) }
    }
  }
}

/// Finds a canvas by the id React passes to the native view.
enum PaperKitCanvasRegistry {
  private struct WeakBox {
    weak var value: PaperKitBackendBox<any PaperKitCanvasBackend>?
  }

  private static let lock = NSLock()
  nonisolated(unsafe) private static var lastId = 0
  nonisolated(unsafe) private static var boxes: [Int: WeakBox] = [:]

  static func nextId() -> Int {
    lock.lock()
    defer { lock.unlock() }
    lastId += 1
    return lastId
  }

  static func register(_ box: PaperKitBackendBox<any PaperKitCanvasBackend>, id: Int) {
    lock.lock()
    defer { lock.unlock() }
    boxes[id] = WeakBox(value: box)
  }

  static func unregister(id: Int) {
    lock.lock()
    defer { lock.unlock() }
    boxes[id] = nil
  }

  static func box(id: Int) -> PaperKitBackendBox<any PaperKitCanvasBackend>? {
    lock.lock()
    defer { lock.unlock() }
    return boxes[id]?.value
  }
}

/// The view React mounts. It hosts the canvas's view controller and nothing else.
@objc final class PaperKitHostView: UIView {
  private var backend: (any PaperKitCanvasBackend)?

  @objc var canvasId: NSNumber = 0 {
    didSet {
      guard oldValue != canvasId else { return }
      backend?.detach(from: self)
      backend = PaperKitCanvasRegistry.box(id: canvasId.intValue)?.value
      backend?.attach(to: self)
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    backend?.hostDidMoveToWindow(self)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    backend?.hostDidLayout(self)
  }
}

@objc(PaperKitViewManager)
final class PaperKitViewManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool {
    true
  }

  override func view() -> UIView! {
    return PaperKitHostView()
  }
}
