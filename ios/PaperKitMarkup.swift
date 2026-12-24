// See PaperKitSupport.swift for the availability rules every PaperKit file follows.
#if canImport(PaperKit) && compiler(>=6.2)
import CoreGraphics
import Foundation
import ImageIO
import PaperKit
import PencilKit
import UIKit

// MARK: - JSON <-> PaperKit values

@available(iOS 26.0, visionOS 26.0, *)
enum PaperKitCodec {
  static let features: [(String, FeatureSet.Feature)] = [
    ("images", .images), ("stickers", .stickers), ("loupes", .loupes), ("links", .links),
    ("shapeFills", .shapeFills), ("shapeStrokes", .shapeStrokes), ("shapeOpacity", .shapeOpacity),
    ("text", .text), ("drawing", .drawing),
  ]
  static let shapes: [(String, ShapeConfiguration.Shape)] = [
    ("rectangle", .rectangle), ("roundedRectangle", .roundedRectangle), ("ellipse", .ellipse),
    ("line", .line), ("chatBubble", .chatBubble), ("regularPolygon", .regularPolygon),
    ("star", .star), ("arrowShape", .arrowShape),
  ]
  static let lineMarkers: [(String, FeatureSet.LineMarkerPositions)] = [
    ("plain", .plain), ("single", .single), ("double", .double),
  ]

  // MARK: Scalars

  static func number(_ object: [String: Any], _ key: String) throws -> CGFloat? {
    return try PencilKitStrokeCodec.finiteNumber(object[key], context: key).map { CGFloat($0) }
  }

  static func required(_ object: [String: Any], _ key: String) throws -> CGFloat {
    guard let value = try number(object, key) else {
      throw PencilKitHybridError.invalidOptions("\(key) is required")
    }
    return value
  }

  static func point(_ raw: Any?, _ name: String) throws -> CGPoint? {
    guard let raw, !(raw is NSNull) else { return nil }
    guard let object = raw as? [String: Any],
      let x = try number(object, "x"), let y = try number(object, "y")
    else {
      throw PencilKitHybridError.invalidOptions("\(name) must be { x, y }")
    }
    return CGPoint(x: x, y: y)
  }

  static func rect(_ raw: Any?, _ name: String) throws -> CGRect? {
    guard let raw, !(raw is NSNull) else { return nil }
    guard let object = raw as? [String: Any],
      let x = try number(object, "x"), let y = try number(object, "y"),
      let width = try number(object, "width"), let height = try number(object, "height"),
      width >= 0, height >= 0
    else {
      throw PencilKitHybridError.invalidOptions("\(name) must be { x, y, width, height }")
    }
    return CGRect(x: x, y: y, width: width, height: height)
  }

  static func encode(_ rect: CGRect) -> [String: Any] {
    let safe = rect.isNull || rect.isInfinite ? .zero : rect
    return ["x": safe.minX, "y": safe.minY, "width": safe.width, "height": safe.height]
  }

  static func encode(_ point: CGPoint) -> [String: Any] {
    return ["x": point.x, "y": point.y]
  }

  /// nil when the key is absent; `.some(nil)` when it is null.
  static func color(_ object: [String: Any], _ key: String) throws -> CGColor?? {
    guard let raw = object[key] else { return nil }
    if raw is NSNull { return .some(nil) }
    guard let string = raw as? String, let color = UIColor.pencilKitCSSColor(string) else {
      throw PencilKitHybridError.invalidOptions("\(key) must be #RRGGBB or #RRGGBBAA")
    }
    return .some(color.cgColor)
  }

  static func hex(_ color: CGColor?) -> Any {
    return color.map { UIColor(cgColor: $0).pencilKitHexRGBA } ?? NSNull()
  }

  static func names<Value>(
    _ raw: Any?,
    _ key: String,
    in table: [(String, Value)]
  ) throws -> [Value]? {
    guard let raw, !(raw is NSNull) else { return nil }
    guard let strings = raw as? [String] else {
      throw PencilKitHybridError.invalidOptions("\(key) must be an array of strings")
    }
    return try strings.map { name in
      guard let match = table.first(where: { $0.0 == name }) else {
        throw PencilKitHybridError.invalidOptions(
          "\(key): \"\(name)\" is not one of \(table.map(\.0).joined(separator: ", "))"
        )
      }
      return match.1
    }
  }

  // MARK: Feature sets

  /// "latest", "version1", "empty", or an object that starts from one of them.
  static func featureSet(_ raw: Any?) throws -> FeatureSet {
    guard let raw, !(raw is NSNull) else { return .latest }
    if let name = raw as? String { return try namedFeatureSet(name) }
    guard let object = raw as? [String: Any] else {
      throw PencilKitHybridError.invalidOptions("featureSet must be a string or an object")
    }
    var set = try namedFeatureSet(object["base"] as? String ?? "latest")
    for feature in try names(object["include"], "include", in: features) ?? [] { set.insert(feature) }
    for feature in try names(object["exclude"], "exclude", in: features) ?? [] { set.remove(feature) }
    if let list = try names(object["shapes"], "shapes", in: shapes) { set.shapes = Set(list) }
    if let inks = object["inks"], !(inks is NSNull) {
      guard let inkNames = inks as? [String] else {
        throw PencilKitHybridError.invalidOptions("inks must be an array of ink types")
      }
      set.inks = Set(
        try inkNames.map { name in
          guard let ink = PencilKitNativeView.inkType(fromString: name) else {
            throw PencilKitHybridError.invalidOptions("inks: \"\(name)\" is not an ink type")
          }
          return ink
        })
    }
    if let markers = try names(object["lineMarkers"], "lineMarkers", in: lineMarkers) {
      set.lineMarkerPositions = markers.reduce(into: []) { $0.formUnion($1) }
    }
    if let exposure = try number(object, "colorMaximumLinearExposure") {
      set.colorMaximumLinearExposure = min(max(exposure, 1), 64)
    }
    return set
  }

  private static func namedFeatureSet(_ name: String) throws -> FeatureSet {
    switch name {
    case "latest": return .latest
    case "version1": return .version1
    case "empty": return .empty
    default:
      throw PencilKitHybridError.invalidOptions("featureSet must be latest, version1 or empty")
    }
  }

  static func encode(_ set: FeatureSet) -> [String: Any] {
    return [
      "contentVersion": set.contentVersion.rawValue,
      "features": features.filter { set.contains($0.1) }.map(\.0),
      "shapes": shapes.filter { set.shapes.contains($0.1) }.map(\.0),
      "inks": PencilKitNativeView.availableInkTypeNames().filter { name in
        PencilKitNativeView.inkType(fromString: name).map(set.inks.contains) ?? false
      },
      "lineMarkers": lineMarkers.filter { set.lineMarkerPositions.contains($0.1) }.map(\.0),
      "colorMaximumLinearExposure": set.colorMaximumLinearExposure,
    ]
  }

  static func encodeLatestFeatureSet() -> [String: Any] {
    return encode(.latest)
  }

  // MARK: Text

  /// A string, or an array of runs `{ text, ...style }`, over a base style.
  static func text(_ raw: Any?, style: Any?) throws -> NSAttributedString {
    let base = style as? [String: Any] ?? [:]
    if let string = raw as? String {
      return NSAttributedString(string: string, attributes: try attributes(base))
    }
    guard let runs = raw as? [[String: Any]] else {
      throw PencilKitHybridError.invalidOptions("text must be a string or an array of text runs")
    }
    let result = NSMutableAttributedString()
    for run in runs {
      guard let string = run["text"] as? String else {
        throw PencilKitHybridError.invalidOptions("every text run needs a text string")
      }
      result.append(
        NSAttributedString(string: string, attributes: try attributes(base.merging(run) { $1 }))
      )
    }
    return result
  }

  private static func attributes(_ style: [String: Any]) throws -> [NSAttributedString.Key: Any] {
    var result: [NSAttributedString.Key: Any] = [:]
    let size = try number(style, "fontSize") ?? 17
    guard size > 0, size <= 2048 else {
      throw PencilKitHybridError.invalidOptions("fontSize must be between 0 and 2048")
    }
    let bold = style["bold"] as? Bool ?? false
    let italic = style["italic"] as? Bool ?? false
    var font = UIFont.systemFont(ofSize: size, weight: bold ? .bold : .regular)
    if let family = style["fontFamily"] as? String {
      guard
        let custom = UIFont(name: family, size: size)
          ?? UIFont.fontNames(forFamilyName: family).first.flatMap({ UIFont(name: $0, size: size) })
      else {
        throw PencilKitHybridError.invalidOptions("fontFamily \"\(family)\" is not installed")
      }
      font = custom
    }
    var traits: UIFontDescriptor.SymbolicTraits = []
    if bold { traits.insert(.traitBold) }
    if italic { traits.insert(.traitItalic) }
    if !traits.isEmpty, let descriptor = font.fontDescriptor.withSymbolicTraits(traits) {
      font = UIFont(descriptor: descriptor, size: size)
    }
    result[.font] = font
    if let color = try color(style, "color"), let color {
      result[.foregroundColor] = UIColor(cgColor: color)
    }
    if style["underline"] as? Bool == true {
      result[.underlineStyle] = NSUnderlineStyle.single.rawValue
    }
    if style["strikethrough"] as? Bool == true {
      result[.strikethroughStyle] = NSUnderlineStyle.single.rawValue
    }
    if let raw = style["alignment"] as? String {
      let table: [String: NSTextAlignment] = [
        "left": .left, "center": .center, "right": .right, "justified": .justified,
        "natural": .natural,
      ]
      guard let alignment = table[raw] else {
        throw PencilKitHybridError.invalidOptions(
          "alignment must be left, center, right, justified or natural"
        )
      }
      let paragraph = NSMutableParagraphStyle()
      paragraph.alignment = alignment
      result[.paragraphStyle] = paragraph
    }
    return result
  }

  // MARK: Images

  static func image(_ data: Data?) throws -> UIImage? {
    return try data.map { try PencilKitDataValidator.image(from: $0) }
  }

  /// The pixels with any EXIF orientation applied.
  static func uprightCGImage(_ image: UIImage) throws -> CGImage {
    if image.imageOrientation == .up, let cgImage = image.cgImage { return cgImage }
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let upright = UIGraphicsImageRenderer(size: image.size, format: format).image { _ in
      image.draw(at: .zero)
    }
    guard let cgImage = upright.cgImage else {
      throw PencilKitHybridError.invalidImage("image data could not be decoded")
    }
    return cgImage
  }

  // MARK: Markup data

  static func markup(_ data: Data) throws -> PaperMarkup {
    do {
      return try PaperMarkup(dataRepresentation: data)
    } catch MarkupError.incompatibleFormatTooNew {
      throw PaperKitError.invalidMarkup("it was saved by a newer version of PaperKit")
    } catch {
      throw PaperKitError.invalidMarkup("the data is not a PaperMarkup document (\(error))")
    }
  }
}

// MARK: - Edits

/// One parsed `PaperKitEdit`. Parsing (JSON, images, strokes, archives) runs
/// off the main thread; `apply` is a quick mutation.
@available(iOS 26.0, visionOS 26.0, *)
struct PaperKitEditRequest {
  let type: String
  let object: [String: Any]
  private let image: UIImage?
  private let drawing: PKDrawing?
  private let markup: PaperMarkup?

  /// Shown in the system Undo menu.
  var actionName: String {
    switch type {
    case "insertShape": return "Insert Shape"
    case "insertLine": return "Insert Line"
    case "insertTextBox": return "Insert Text"
    case "insertImage": return "Insert Image"
    case "insertLink": return "Insert Link"
    case "insertLoupe": return "Insert Loupe"
    case "removeElements": return "Delete"
    default: return "Edit Markup"
    }
  }

  init(json: String, data: Data?) throws {
    object = try PaperKitJSON.parse(
      json,
      fieldName: "editJson",
      maxCollectionEntries: PencilKitStrokeLimits.maxJSONCollectionEntries
    )
    guard let type = object["type"] as? String else {
      throw PencilKitHybridError.invalidOptions("edit type is required")
    }
    self.type = type
    var image: UIImage?
    var drawing: PKDrawing?
    var markup: PaperMarkup?
    switch type {
    case "insertImage":
      guard let decoded = try PaperKitCodec.image(data) else {
        throw PencilKitHybridError.invalidOptions("insertImage needs image data")
      }
      image = decoded
    case "updateElement":
      image = try PaperKitCodec.image(data)
    case "appendStrokes":
      drawing = PKDrawing(strokes: try PencilKitStrokeCodec.decodeStrokes(from: object))
    case "appendDrawing":
      do {
        drawing = try PKDrawing(data: data ?? Data())
      } catch {
        throw PencilKitHybridError.invalidDrawing("data is not a PKDrawing archive")
      }
    case "appendMarkup":
      markup = try PaperKitCodec.markup(data ?? Data())
    default:
      break
    }
    self.image = image
    self.drawing = drawing
    self.markup = markup
  }

  /// - Parameter place: picks a frame for content whose edit has no position.
  /// - Returns: the ids of the inserted elements (iOS 27+; empty before).
  func apply(to target: inout PaperMarkup, place: (CGSize) -> CGRect) throws -> [String] {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      let before = Set(target.subelements.ids)
      try applyElementEdit(to: &target, place: place)
      return target.subelements.ids.filter { !before.contains($0) }.map(PaperKitElementCodec.encodeID)
    }
    #endif
    try applyBasicEdit(to: &target, place: place)
    return []
  }

  private func frame(defaultSize: CGSize, place: (CGSize) -> CGRect) throws -> CGRect {
    guard let raw = object["frame"], !(raw is NSNull) else { return place(defaultSize) }
    guard let frame = raw as? [String: Any] else {
      throw PencilKitHybridError.invalidOptions("frame must be an object")
    }
    let width = try PaperKitCodec.number(frame, "width") ?? defaultSize.width
    let height = try PaperKitCodec.number(frame, "height") ?? defaultSize.height
    guard width > 0, height > 0 else {
      throw PencilKitHybridError.invalidOptions("frame width and height must be positive")
    }
    guard let x = try PaperKitCodec.number(frame, "x"), let y = try PaperKitCodec.number(frame, "y")
    else { return place(CGSize(width: width, height: height)) }
    return CGRect(x: x, y: y, width: width, height: height)
  }

  /// The image's pixel size, scaled down to fit a 320 pt square.
  private func defaultImageSize(_ image: UIImage) -> CGSize {
    let scale = min(1, 320 / max(image.size.width, image.size.height, 1))
    return CGSize(width: image.size.width * scale, height: image.size.height * scale)
  }

  private func shapeConfiguration() throws -> ShapeConfiguration {
    let name = (object["shape"] as? String)
      ?? ((object["shape"] as? [String: Any])?["type"] as? String)
      ?? "rectangle"
    guard let type = try PaperKitCodec.names([name], "shape", in: PaperKitCodec.shapes)?.first else {
      throw PencilKitHybridError.invalidOptions("shape is required")
    }
    let fill = try PaperKitCodec.color(object, "fillColor") ?? nil
    let stroke = try PaperKitCodec.color(object, "strokeColor") ?? nil
    // A shape with neither fill nor stroke would be invisible.
    let visibleStroke = fill == nil && stroke == nil ? UIColor.black.cgColor : stroke
    return ShapeConfiguration(
      type: type,
      fillColor: fill,
      strokeColor: visibleStroke,
      lineWidth: try PaperKitCodec.number(object, "lineWidth") ?? (visibleStroke == nil ? 0 : 2)
    )
  }

  private func linePoints() throws -> (CGPoint, CGPoint) {
    guard let start = try PaperKitCodec.point(object["from"], "from"),
      let end = try PaperKitCodec.point(object["to"], "to")
    else {
      throw PencilKitHybridError.invalidOptions("insertLine needs from and to points")
    }
    return (start, end)
  }

  /// Edits that exist since iOS 26.
  private func applyBasicEdit(to target: inout PaperMarkup, place: (CGSize) -> CGRect) throws {
    let rotation = try PaperKitCodec.number(object, "rotation") ?? 0
    switch type {
    case "insertShape":
      target.insertNewShape(
        configuration: try shapeConfiguration(),
        frame: try frame(defaultSize: CGSize(width: 120, height: 120), place: place),
        rotation: rotation
      )
    case "insertLine":
      let (start, end) = try linePoints()
      let color = try PaperKitCodec.color(object, "strokeColor") ?? nil
      target.insertNewLine(
        configuration: ShapeConfiguration(
          type: .line,
          fillColor: nil,
          strokeColor: color ?? UIColor.black.cgColor,
          lineWidth: try PaperKitCodec.number(object, "lineWidth") ?? 3
        ),
        from: start,
        to: end,
        startMarker: object["startMarker"] as? Bool ?? false,
        endMarker: object["endMarker"] as? Bool ?? false
      )
    case "insertTextBox":
      target.insertNewTextbox(
        attributedText: try PaperKitCodec.text(object["text"], style: object["textStyle"]),
        frame: try frame(defaultSize: CGSize(width: 200, height: 44), place: place),
        rotation: rotation
      )
    case "insertImage":
      guard let image else { return }
      target.insertNewImage(
        try PaperKitCodec.uprightCGImage(image),
        frame: try frame(defaultSize: defaultImageSize(image), place: place),
        rotation: rotation
      )
    case "appendStrokes", "appendDrawing":
      if let drawing { target.append(contentsOf: drawing) }
    case "appendMarkup":
      if let markup { target.append(contentsOf: markup) }
    case "transform":
      guard let raw = object["transform"] else {
        throw PencilKitHybridError.invalidOptions("transform is required")
      }
      target.transformContent(try PencilKitStrokeCodec.decodeTransform(raw, context: "transform"))
    case "setBounds":
      guard let bounds = try PaperKitCodec.rect(object["bounds"], "bounds"), !bounds.isEmpty else {
        throw PencilKitHybridError.invalidOptions("bounds must not be empty")
      }
      target.bounds = bounds
    case "removeUnsupported":
      target.removeContentUnsupported(by: try PaperKitCodec.featureSet(object["featureSet"]))
    case "insertLink", "insertLoupe", "updateElement", "removeElements", "reorderElements",
      "setBackgroundColor":
      throw PaperKitError.unsupported("PaperKit \(type)", 27)
    default:
      throw PencilKitHybridError.invalidOptions("unknown edit type \(type)")
    }
  }

  #if compiler(>=6.4)
  /// iOS 27 edits, plus the options iOS 26 has no API for (ids, opacity,
  /// interactions, shape parameters); everything else falls through.
  @available(iOS 27.0, visionOS 27.0, *)
  private func applyElementEdit(to target: inout PaperMarkup, place: (CGSize) -> CGRect) throws {
    let rotation = try PaperKitCodec.number(object, "rotation") ?? 0
    switch type {
    case "insertShape":
      let configuration = try shapeConfiguration()
      var shape = ShapeMarkup(
        shape: try PaperKitElementCodec.shape(object["shape"] ?? "rectangle"),
        frame: try frame(defaultSize: CGSize(width: 120, height: 120), place: place),
        rotation: rotation,
        fillColor: configuration.fillColor,
        strokeColor: configuration.strokeColor,
        lineWidth: configuration.lineWidth
      )
      if object["text"] != nil {
        shape.attributedText = try PaperKitElementCodec.attributedText(object)
      }
      try insert(shape, options: ["opacity", "interactions", "autoresizing"], into: &target)
    case "insertImage":
      guard let image else { return }
      let markup = ImageMarkup(
        image: try PaperKitCodec.uprightCGImage(image),
        frame: try frame(defaultSize: defaultImageSize(image), place: place),
        rotation: rotation
      )
      try insert(
        markup,
        options: ["opacity", "interactions", "contentsBounds", "accessibilityDescription"],
        into: &target
      )
    case "insertLink":
      guard let string = object["url"] as? String, let url = URL(string: string) else {
        throw PencilKitHybridError.invalidOptions("insertLink needs a valid url")
      }
      let link = LinkMarkup(
        url: url,
        frame: try frame(defaultSize: CGSize(width: 240, height: 80), place: place)
      )
      try insert(link, options: ["rotation", "interactions"], into: &target)
    case "insertLoupe":
      let loupe = LoupeMarkup(
        frame: try frame(defaultSize: CGSize(width: 140, height: 140), place: place)
      )
      try insert(
        loupe,
        options: ["magnification", "strokeColor", "lineWidth", "interactions"],
        into: &target
      )
    case "updateElement":
      guard let rawID = object["id"] as? String, let changes = object["changes"] as? [String: Any]
      else {
        throw PencilKitHybridError.invalidOptions("updateElement needs id and changes")
      }
      let id = try PaperKitElementCodec.decodeID(rawID)
      guard let element = target.subelements[id] else { throw PaperKitError.elementNotFound(rawID) }
      target.subelements[id] = try PaperKitElementCodec.update(element, changes: changes, image: image)
    case "removeElements":
      let ids = Set(try PaperKitElementCodec.ids(object["ids"]))
      target.subelements.removeAll { ids.contains($0.elementID) }
    case "reorderElements":
      // Moving one element after another to the end keeps their ids.
      // insert(_:at:), or removing everything first, can put an element back
      // at its old index. PaperKit itself keeps ink above everything else.
      let order = try PaperKitElementCodec.ids(object["ids"])
      let elements = Array(target.subelements)
      guard order.count == elements.count, Set(order) == Set(elements.map(\.elementID)) else {
        throw PencilKitHybridError.invalidOptions("ids must list every element exactly once")
      }
      for id in order {
        if let element = target.subelements.removeElement(for: id) {
          target.subelements.append(element)
        }
      }
    case "setBackgroundColor":
      target.backgroundColor = try PaperKitCodec.color(object, "color") ?? nil
    default:
      try applyBasicEdit(to: &target, place: place)
    }
  }

  @available(iOS 27.0, visionOS 27.0, *)
  private func insert(
    _ element: any Markup,
    options: Set<String>,
    into target: inout PaperMarkup
  ) throws {
    let element = try PaperKitElementCodec.update(
      element,
      changes: object.filter { options.contains($0.key) },
      image: nil
    )
    guard target.subelements.append(element).inserted else {
      throw PaperKitError.insertionRefused(PaperKitElementCodec.typeName(element))
    }
  }
  #endif
}

// MARK: - iOS 27 elements

#if compiler(>=6.4)
@available(iOS 27.0, visionOS 27.0, *)
enum PaperKitElementCodec {
  static let interactions: [(String, MarkupInteractions)] = [
    ("rotate", .rotate), ("resize", .resize), ("delete", .delete), ("move", .move),
    ("style", .style), ("select", .select),
  ]

  // MARK: Ids

  static func encodeID(_ id: MarkupOrderedSet.ElementID) -> String {
    return id.rawValue.base64EncodedString()
  }

  static func decodeID(_ string: String) throws -> MarkupOrderedSet.ElementID {
    guard let data = Data(base64Encoded: string),
      let id = MarkupOrderedSet.ElementID(rawValue: data)
    else {
      throw PencilKitHybridError.invalidOptions("\"\(string)\" is not a PaperKit element id")
    }
    return id
  }

  static func ids(_ raw: Any?) throws -> [MarkupOrderedSet.ElementID] {
    guard let strings = raw as? [String] else {
      throw PencilKitHybridError.invalidOptions("ids must be an array of element ids")
    }
    return try strings.map(decodeID)
  }

  static func typeName(_ element: any Markup) -> String {
    switch element {
    case is ShapeMarkup: return "shape"
    case is ImageMarkup: return "image"
    case is LinkMarkup: return "link"
    case is LoupeMarkup: return "loupe"
    case is PKStroke: return "stroke"
    default: return "unknown"
    }
  }

  // MARK: Encoding

  static func encode(_ element: any Markup, includeStrokes: Bool) -> [String: Any] {
    var result: [String: Any] = [
      "id": encodeID(element.elementID),
      "type": typeName(element),
      "frame": PaperKitCodec.encode(element.frame),
      "renderFrame": PaperKitCodec.encode(element.renderFrame),
      "rotation": element.rotation,
      "interactions": interactions.filter { element.allowedInteractions.contains($0.1) }.map(\.0),
    ]
    switch element {
    case let shape as ShapeMarkup:
      result["shape"] = encode(shape.shape)
      result["fillColor"] = PaperKitCodec.hex(shape.fillColor)
      result["strokeColor"] = PaperKitCodec.hex(shape.strokeColor)
      result["lineWidth"] = shape.lineWidth
      result["opacity"] = shape.opacity
      result["startMarker"] = shape.startLineMarker == .arrow
      result["endMarker"] = shape.endLineMarker == .arrow
      result["text"] = String(shape.attributedText.characters)
      result["textRuns"] = textRuns(shape.attributedText)
      var autoresizing: [String] = []
      if shape.autoresizing.contains(.flexibleWidth) { autoresizing.append("width") }
      if shape.autoresizing.contains(.flexibleHeight) { autoresizing.append("height") }
      result["autoresizing"] = autoresizing
    case let image as ImageMarkup:
      result["opacity"] = image.opacity
      result["contentsBounds"] = PaperKitCodec.encode(image.contentsBounds)
      result["orientation"] = Int(image.orientation.rawValue)
      result["accessibilityDescription"] = image.accessibilityDescription ?? NSNull()
    case let link as LinkMarkup:
      result["url"] = link.url.absoluteString
    case let loupe as LoupeMarkup:
      result["magnification"] = loupe.magnification
      result["strokeColor"] = PaperKitCodec.hex(loupe.strokeColor)
      result["lineWidth"] = loupe.lineWidth
    case let stroke as PKStroke:
      result["strokeId"] = stroke.id.uuidString
      if includeStrokes { result["stroke"] = PencilKitStrokeCodec.encode(stroke) }
    default:
      break
    }
    return result
  }

  static func encode(_ shape: ShapeMarkup.Shape) -> [String: Any] {
    switch shape {
    case .rectangle(let value):
      return ["type": "rectangle", "cornerRadius": value.cornerRadius ?? 0]
    case .ellipse:
      return ["type": "ellipse"]
    case .line(let value):
      var result: [String: Any] = [
        "type": "line",
        "start": PaperKitCodec.encode(value.start),
        "end": PaperKitCodec.encode(value.end),
      ]
      if let control = value.control { result["control"] = PaperKitCodec.encode(control) }
      return result
    case .chatBubble(let value):
      return [
        "type": "chatBubble",
        "tailLocation": PaperKitCodec.encode(value.tailLocation),
        "tailAngle": value.tailAngle,
      ]
    case .regularPolygon(let value):
      return ["type": "regularPolygon", "sides": value.sides]
    case .star(let value):
      return ["type": "star", "points": value.points, "innerRadius": value.innerRadius]
    case .arrowShape(let value):
      return ["type": "arrowShape", "cornerPoint": PaperKitCodec.encode(value.cornerPoint)]
    @unknown default:
      return ["type": "unknown"]
    }
  }

  private static func textRuns(_ text: AttributedString) -> [[String: Any]] {
    guard let string = try? NSAttributedString(text, including: \.uiKit), string.length > 0 else {
      return []
    }
    var runs: [[String: Any]] = []
    string.enumerateAttributes(in: NSRange(location: 0, length: string.length)) { values, range, _ in
      var run: [String: Any] = ["text": string.attributedSubstring(from: range).string]
      if let font = values[.font] as? UIFont {
        run["fontSize"] = font.pointSize
        run["fontFamily"] = font.familyName
        run["bold"] = font.fontDescriptor.symbolicTraits.contains(.traitBold)
        run["italic"] = font.fontDescriptor.symbolicTraits.contains(.traitItalic)
      }
      if let color = values[.foregroundColor] as? UIColor { run["color"] = color.pencilKitHexRGBA }
      if let underline = values[.underlineStyle] as? Int { run["underline"] = underline != 0 }
      if let strike = values[.strikethroughStyle] as? Int { run["strikethrough"] = strike != 0 }
      runs.append(run)
    }
    return runs
  }

  // MARK: Decoding

  /// A shape name, or `{ type, ...parameters }`. Missing parameters keep
  /// PaperKit's defaults for that shape.
  static func shape(_ raw: Any) throws -> ShapeMarkup.Shape {
    let object = raw as? [String: Any] ?? ["type": raw]
    guard
      let kind = try PaperKitCodec.names([object["type"] as? String ?? ""], "shape", in: PaperKitCodec.shapes)?
        .first
    else { throw PencilKitHybridError.invalidOptions("shape type is required") }
    var shape = ShapeMarkup.Shape(configurationType: kind)
    switch shape {
    case .rectangle(var value):
      if let radius = try PaperKitCodec.number(object, "cornerRadius") {
        value.cornerRadius = radius > 0 ? radius : nil
      }
      shape = .rectangle(value)
    case .line(var value):
      if let start = try PaperKitCodec.point(object["start"], "start") { value.start = start }
      if let end = try PaperKitCodec.point(object["end"], "end") { value.end = end }
      if object["control"] != nil { value.control = try PaperKitCodec.point(object["control"], "control") }
      shape = .line(value)
    case .chatBubble(var value):
      if let location = try PaperKitCodec.point(object["tailLocation"], "tailLocation") {
        value.tailLocation = location
      }
      if let angle = try PaperKitCodec.number(object, "tailAngle") { value.tailAngle = angle }
      shape = .chatBubble(value)
    case .regularPolygon(var value):
      if let sides = try PaperKitCodec.number(object, "sides") {
        guard sides >= 3, sides <= 100 else {
          throw PencilKitHybridError.invalidOptions("sides must be between 3 and 100")
        }
        value.sides = Int(sides)
      }
      shape = .regularPolygon(value)
    case .star(var value):
      if let points = try PaperKitCodec.number(object, "points") {
        guard points >= 3, points <= 100 else {
          throw PencilKitHybridError.invalidOptions("points must be between 3 and 100")
        }
        value.points = Int(points)
      }
      if let radius = try PaperKitCodec.number(object, "innerRadius") { value.innerRadius = radius }
      shape = .star(value)
    case .arrowShape(var value):
      if let corner = try PaperKitCodec.point(object["cornerPoint"], "cornerPoint") {
        value.cornerPoint = corner
      }
      shape = .arrowShape(value)
    default:
      break
    }
    return shape
  }

  static func attributedText(_ object: [String: Any]) throws -> AttributedString {
    let text = try PaperKitCodec.text(object["text"], style: object["textStyle"])
    return try AttributedString(text, including: \.uiKit)
  }

  private static func decodeInteractions(_ raw: Any) throws -> MarkupInteractions {
    if let name = raw as? String {
      switch name {
      case "all": return .all
      case "readOnly": return .readOnly
      default:
        throw PencilKitHybridError.invalidOptions("interactions must be all, readOnly or an array")
      }
    }
    return (try PaperKitCodec.names(raw, "interactions", in: interactions) ?? [])
      .reduce(into: []) { $0.formUnion($1) }
  }

  /// Applies the keys present in `changes`. A key the element's type does not
  /// have is an error, so typos do not pass silently.
  static func update(
    _ original: any Markup,
    changes: [String: Any],
    image: UIImage?
  ) throws -> any Markup {
    var element = original
    var unused = Set(changes.keys)
    func has(_ key: String) -> Bool { unused.remove(key) != nil }

    if has("frame"), let frame = try PaperKitCodec.rect(changes["frame"], "frame") {
      element.frame = frame
    }
    if has("rotation") { element.rotation = try PaperKitCodec.required(changes, "rotation") }
    if has("transform"), let raw = changes["transform"] {
      element.applyTransform(try PencilKitStrokeCodec.decodeTransform(raw, context: "transform"))
    }
    if has("interactions"), let raw = changes["interactions"] {
      element.allowedInteractions = try decodeInteractions(raw)
    }

    if image != nil, !(element is ImageMarkup) {
      throw PencilKitHybridError.invalidOptions("only image elements take image data")
    }
    switch element {
    case var shape as ShapeMarkup:
      if has("shape"), let raw = changes["shape"] { shape.shape = try self.shape(raw) }
      if has("fillColor") { shape.fillColor = try PaperKitCodec.color(changes, "fillColor") ?? nil }
      if has("strokeColor") {
        shape.strokeColor = try PaperKitCodec.color(changes, "strokeColor") ?? nil
      }
      if has("lineWidth") { shape.lineWidth = try PaperKitCodec.required(changes, "lineWidth") }
      if has("opacity") { shape.opacity = try PaperKitCodec.required(changes, "opacity") }
      if has("startMarker") {
        shape.startLineMarker = changes["startMarker"] as? Bool == true ? .arrow : .none
      }
      if has("endMarker") {
        shape.endLineMarker = changes["endMarker"] as? Bool == true ? .arrow : .none
      }
      if has("text") {
        _ = has("textStyle")
        shape.attributedText = try attributedText(changes)
      }
      if has("autoresizing") {
        let names = changes["autoresizing"] as? [String] ?? []
        var mask: MarkupAutoresizing = []
        if names.contains("width") { mask.insert(.flexibleWidth) }
        if names.contains("height") { mask.insert(.flexibleHeight) }
        shape.autoresizing = mask
      }
      element = shape
    case var markup as ImageMarkup:
      if let image { markup.replaceImage(with: try PaperKitCodec.uprightCGImage(image)) }
      if has("opacity") { markup.opacity = try PaperKitCodec.required(changes, "opacity") }
      if has("contentsBounds"),
        let bounds = try PaperKitCodec.rect(changes["contentsBounds"], "contentsBounds")
      {
        markup.contentsBounds = bounds
      }
      if has("orientation") {
        let raw = try PaperKitCodec.required(changes, "orientation")
        guard raw >= 1, raw <= 8, let orientation = CGImagePropertyOrientation(rawValue: UInt32(raw))
        else { throw PencilKitHybridError.invalidOptions("orientation must be an EXIF value, 1-8") }
        markup.orientation = orientation
      }
      if has("accessibilityDescription") {
        markup.accessibilityDescription = changes["accessibilityDescription"] as? String
      }
      element = markup
    case var link as LinkMarkup:
      if has("url") {
        guard let string = changes["url"] as? String, let url = URL(string: string) else {
          throw PencilKitHybridError.invalidOptions("url must be a valid URL")
        }
        link.url = url
      }
      element = link
    case var loupe as LoupeMarkup:
      if has("magnification") {
        loupe.magnification = try PaperKitCodec.required(changes, "magnification")
      }
      if has("strokeColor") {
        loupe.strokeColor = try PaperKitCodec.color(changes, "strokeColor") ?? nil
      }
      if has("lineWidth") { loupe.lineWidth = try PaperKitCodec.required(changes, "lineWidth") }
      element = loupe
    case var stroke as PKStroke:
      if has("strokeColor"), let color = try PaperKitCodec.color(changes, "strokeColor"), let color {
        stroke.ink = PKInk(stroke.ink.inkType, color: UIColor(cgColor: color))
      }
      element = stroke
    default:
      break
    }
    guard unused.isEmpty else {
      throw PencilKitHybridError.invalidOptions(
        "\(unused.sorted().joined(separator: ", ")) cannot be set on a \(typeName(original)) element"
      )
    }
    return element
  }
}
#endif

// MARK: - Background content

/// What is being marked up: an image or one PDF page, drawn under the markup.
@available(iOS 26.0, visionOS 26.0, *)
struct PaperKitBackground: @unchecked Sendable {
  enum Content {
    case image(UIImage)
    case pdf(CGPDFPage)
  }

  let content: Content
  /// In canvas coordinates.
  let frame: CGRect
  /// PDF only.
  let pageCount: Int

  /// `options`: `{ page?: number (1-based), frame?: rect }`.
  init(data: Data, options: [String: Any]) throws {
    let size: CGSize
    if data.starts(with: Array("%PDF".utf8)) {
      guard let provider = CGDataProvider(data: data as CFData),
        let document = CGPDFDocument(provider), document.isUnlocked
      else {
        throw PencilKitHybridError.invalidOptions("the PDF could not be opened")
      }
      let number = try PaperKitCodec.number(options, "page") ?? 1
      guard number >= 1, number <= CGFloat(document.numberOfPages),
        let page = document.page(at: Int(number))
      else {
        throw PencilKitHybridError.invalidOptions(
          "page must be between 1 and \(document.numberOfPages)"
        )
      }
      content = .pdf(page)
      pageCount = document.numberOfPages
      size = Self.size(of: page)
    } else {
      let image = try PencilKitDataValidator.image(from: data)
      content = .image(image)
      pageCount = 1
      size = image.size
    }
    frame = try PaperKitCodec.rect(options["frame"], "frame") ?? CGRect(origin: .zero, size: size)
    guard !frame.isEmpty else {
      throw PencilKitHybridError.invalidOptions("the background frame must not be empty")
    }
  }

  static func size(of page: CGPDFPage) -> CGSize {
    let box = page.getBoxRect(.cropBox)
    return abs(page.rotationAngle) % 180 == 90
      ? CGSize(width: box.height, height: box.width)
      : box.size
  }

  /// Draws into a context whose origin is top-left, like UIKit's.
  func draw(in context: CGContext, rect: CGRect) {
    context.saveGState()
    defer { context.restoreGState() }
    switch content {
    case .image(let image):
      UIGraphicsPushContext(context)
      image.draw(in: rect)
      UIGraphicsPopContext()
    case .pdf(let page):
      let size = Self.size(of: page)
      context.setFillColor(gray: 1, alpha: 1)
      context.fill(rect)
      context.translateBy(x: rect.minX, y: rect.maxY)
      context.scaleBy(x: rect.width / size.width, y: -rect.height / size.height)
      context.concatenate(
        page.getDrawingTransform(
          .cropBox,
          rect: CGRect(origin: .zero, size: size),
          rotate: 0,
          preserveAspectRatio: true
        )
      )
      context.clip(to: page.getBoxRect(.cropBox))
      context.drawPDFPage(page)
    }
  }
}

/// The controller's `contentView`. PaperKit stretches that view over the whole
/// canvas, so the background sits inside it at its own frame.
@available(iOS 26.0, visionOS 26.0, *)
final class PaperKitBackgroundView: UIView {
  private let background: PaperKitBackground
  private let page: UIView

  init(_ background: PaperKitBackground) {
    self.background = background
    switch background.content {
    case .image(let image):
      page = UIImageView(image: image)
      page.contentMode = .scaleToFill
    case .pdf:
      page = PaperKitPDFPageView(background: background)
    }
    super.init(frame: background.frame)
    isUserInteractionEnabled = false
    addSubview(page)
  }

  required init?(coder: NSCoder) { nil }

  override func layoutSubviews() {
    super.layoutSubviews()
    page.frame = background.frame.offsetBy(dx: -frame.minX, dy: -frame.minY)
  }
}

/// Draws a PDF page in tiles, so it stays sharp when the canvas zooms in.
@available(iOS 26.0, visionOS 26.0, *)
final class PaperKitPDFPageView: UIView {
  private final class TiledLayer: CATiledLayer {
    override class func fadeDuration() -> CFTimeInterval { 0 }
  }

  override class var layerClass: AnyClass { TiledLayer.self }

  private nonisolated let background: PaperKitBackground
  private nonisolated let size: CGSize

  init(background: PaperKitBackground) {
    self.background = background
    size = background.frame.size
    super.init(frame: CGRect(origin: .zero, size: background.frame.size))
    backgroundColor = .white
    if let layer = layer as? CATiledLayer {
      layer.levelsOfDetail = 5
      layer.levelsOfDetailBias = 4
      layer.tileSize = CGSize(width: 1024, height: 1024)
    }
  }

  required init?(coder: NSCoder) { nil }

  // CATiledLayer calls this on background threads; UIKit's draw(_:) must be
  // overridden for the layer to ask for content at all.
  override func draw(_ rect: CGRect) {}

  override nonisolated func draw(_ layer: CALayer, in context: CGContext) {
    background.draw(in: context, rect: CGRect(origin: .zero, size: size))
  }
}

// MARK: - Rendering

@available(iOS 26.0, visionOS 26.0, *)
struct PaperKitRenderRequest {
  let format: PencilKitDocumentFormat
  private let region: Any?
  private let scale: CGFloat
  private let quality: CGFloat
  private let backgroundColor: CGColor?
  private let options: RenderingOptions
  private let includeBackground: Bool

  init(_ json: String, viewIsDark: Bool) throws {
    let object = try PaperKitJSON.parse(json, fieldName: "optionsJson")
    guard let format = PencilKitDocumentFormat(rawValue: object["format"] as? String ?? "png"),
      format != .archive
    else {
      throw PencilKitHybridError.invalidOptions("format must be png, jpeg or pdf")
    }
    self.format = format
    region = object["region"]
    scale = try PaperKitCodec.number(object, "scale") ?? 1
    guard scale >= 0.05, scale <= 8 else {
      throw PencilKitHybridError.invalidOptions("scale must be between 0.05 and 8")
    }
    quality = min(max(try PaperKitCodec.number(object, "quality") ?? 0.9, 0), 1)
    backgroundColor = try PaperKitCodec.color(object, "backgroundColor") ?? nil
    let dark: Bool
    switch object["appearance"] as? String ?? "light" {
    case "light": dark = false
    case "dark": dark = true
    case "view": dark = viewIsDark
    default: throw PencilKitHybridError.invalidOptions("appearance must be light, dark, or view")
    }
    options = RenderingOptions(
      darkUserInterfaceStyle: dark,
      layoutRightToLeft: object["rightToLeft"] as? Bool ?? false
    )
    includeBackground = object["includeBackground"] as? Bool ?? true
  }

  struct Output: Sendable {
    let data: Data
    let size: CGSize
  }

  /// Runs off the main thread.
  func render(_ markup: PaperMarkup, background: PaperKitBackground?) async throws -> Output {
    let rect = try resolvedRegion(markup)
    if format == .pdf {
      let data = NSMutableData()
      var mediaBox = CGRect(origin: .zero, size: rect.size)
      guard let consumer = CGDataConsumer(data: data),
        let context = CGContext(consumer: consumer, mediaBox: &mediaBox, nil)
      else { throw PencilKitHybridError.exportFailed("no PDF context") }
      context.beginPDFPage(nil)
      context.translateBy(x: 0, y: rect.height)
      context.scaleBy(x: 1, y: -1)
      await draw(markup, background: background, rect: rect, in: context)
      context.endPDFPage()
      context.closePDF()
      return Output(data: data as Data, size: rect.size)
    }

    let width = (rect.width * scale).rounded(.up)
    let height = (rect.height * scale).rounded(.up)
    let maximum = CGFloat(PencilKitImportLimits.maxImageDimension)
    guard width >= 1, height >= 1, width <= maximum, height <= maximum,
      width * height <= CGFloat(PencilKitImportLimits.maxImagePixelCount)
    else {
      throw PencilKitHybridError.invalidOptions(
        "the image must be 1-\(PencilKitImportLimits.maxImageDimension)px per side and at most "
          + "\(PencilKitImportLimits.maxImagePixelCount) pixels"
      )
    }
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil,
        width: Int(width),
        height: Int(height),
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: space,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
      )
    else { throw PencilKitHybridError.exportFailed("no bitmap context") }
    if format == .jpeg {
      context.setFillColor(gray: 1, alpha: 1)
      context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    }
    // PaperKit draws y-down, like UIKit.
    context.translateBy(x: 0, y: height)
    context.scaleBy(x: scale, y: -scale)
    await draw(markup, background: background, rect: rect, in: context)
    let image = context.makeImage().map { UIImage(cgImage: $0) }
    guard let data = format == .png ? image?.pngData() : image?.jpegData(compressionQuality: quality)
    else { throw PencilKitHybridError.exportFailed("image encoding produced no data") }
    return Output(data: data, size: CGSize(width: width, height: height))
  }

  private func draw(
    _ markup: PaperMarkup,
    background: PaperKitBackground?,
    rect: CGRect,
    in context: CGContext
  ) async {
    context.translateBy(x: -rect.minX, y: -rect.minY)
    context.clip(to: rect)
    // PaperMarkup.draw paints elements only, not the document's own color.
    var color = backgroundColor
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *), color == nil, includeBackground {
      color = markup.backgroundColor
    }
    #endif
    if let color {
      context.setFillColor(color)
      context.fill(rect)
    }
    if includeBackground, let background { background.draw(in: context, rect: background.frame) }
    await markup.draw(in: context, frame: rect, options: options)
  }

  private func resolvedRegion(_ markup: PaperMarkup) throws -> CGRect {
    let rect: CGRect
    switch region as? String {
    case "content": rect = markup.contentsRenderFrame.integral
    case "bounds": rect = markup.bounds
    case .some(let name):
      throw PencilKitHybridError.invalidOptions("unknown region \(name)")
    case nil: rect = try PaperKitCodec.rect(region, "region") ?? markup.bounds
    }
    guard !rect.isNull, !rect.isInfinite, rect.width > 0, rect.height > 0 else {
      throw PencilKitHybridError.invalidOptions("nothing to render: the region is empty")
    }
    return rect
  }

  func encodeFile(_ output: Output) throws -> [String: Any] {
    let url = try PencilKitDocumentFileStore.write(output.data, format: format)
    return [
      "fileUrl": url.absoluteString,
      "mimeType": format.mimeType,
      "byteLength": output.data.count,
      "width": output.size.width,
      "height": output.size.height,
    ]
  }
}

// MARK: - Shared document operations

/// Read-only operations on a markup value. They are `nonisolated async`, so
/// they run off the main thread even when a main-actor type calls them.
@available(iOS 26.0, visionOS 26.0, *)
enum PaperKitQueries {
  static func decode(_ data: Data) async throws -> PaperMarkup {
    return try PaperKitCodec.markup(data)
  }

  static func edit(_ json: String, data: Data?) async throws -> PaperKitEditRequest {
    return try PaperKitEditRequest(json: json, data: data)
  }

  static func info(_ markup: PaperMarkup) -> [String: Any] {
    var result: [String: Any] = [
      "bounds": PaperKitCodec.encode(markup.bounds),
      "contentFrame": PaperKitCodec.encode(markup.contentsRenderFrame),
      "featureSet": PaperKitCodec.encode(markup.featureSet),
    ]
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      result["elementCount"] = markup.subelements.count
      result["backgroundColor"] = PaperKitCodec.hex(markup.backgroundColor)
    }
    #endif
    return result
  }

  static func elements(_ markup: PaperMarkup, optionsJson: String) async throws -> [String: Any] {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      let options = try PaperKitJSON.parse(optionsJson, fieldName: "optionsJson")
      let includeStrokes = options["includeStrokes"] as? Bool ?? false
      var elements = Array(markup.subelements)
      if let raw = options["ids"], !(raw is NSNull) {
        let ids = Set(try PaperKitElementCodec.ids(raw))
        elements = elements.filter { ids.contains($0.elementID) }
      }
      return [
        "elements": elements.map { PaperKitElementCodec.encode($0, includeStrokes: includeStrokes) }
      ]
    }
    #endif
    throw PaperKitError.unsupported("PaperKit element access", 27)
  }

  static func elementImage(_ markup: PaperMarkup, id: String) async throws -> Data {
    #if compiler(>=6.4)
    if #available(iOS 27.0, visionOS 27.0, *) {
      guard let element = markup.subelements[try PaperKitElementCodec.decodeID(id)] else {
        throw PaperKitError.elementNotFound(id)
      }
      guard let image = element as? ImageMarkup, let cgImage = await image.image,
        let data = UIImage(cgImage: cgImage).pngData()
      else {
        throw PencilKitHybridError.invalidOptions("the element has no image")
      }
      return data
    }
    #endif
    throw PaperKitError.unsupported("PaperKit element access", 27)
  }

  static func render(
    _ markup: PaperMarkup,
    background: PaperKitBackground?,
    request: PaperKitRenderRequest
  ) async throws -> PaperKitRenderRequest.Output {
    return try await request.render(markup, background: background)
  }

  /// Centers content of `size` in `bounds`.
  static func centered(_ size: CGSize, in bounds: CGRect) -> CGRect {
    return CGRect(
      x: bounds.midX - size.width / 2,
      y: bounds.midY - size.height / 2,
      width: size.width,
      height: size.height
    )
  }
}

/// A markup document without a view.
@available(iOS 26.0, visionOS 26.0, *)
@MainActor
final class PaperKitDocumentCore: PaperKitMarkupBackend {
  private var markup = PaperMarkup(bounds: CGRect(x: 0, y: 0, width: 768, height: 1024))

  func setData(_ data: Data) async throws { markup = try await PaperKitQueries.decode(data) }
  func getData() async throws -> Data { try await markup.dataRepresentation() }
  func info() async throws -> [String: Any] { PaperKitQueries.info(markup) }
  func indexableContent() async throws -> String? { await markup.indexableContent }

  func edit(_ json: String, data: Data?) async throws -> [String: Any] {
    let request = try await PaperKitQueries.edit(json, data: data)
    let bounds = markup.bounds
    return ["ids": try request.apply(to: &markup) { PaperKitQueries.centered($0, in: bounds) }]
  }

  func elements(_ optionsJson: String) async throws -> [String: Any] {
    return try await PaperKitQueries.elements(markup, optionsJson: optionsJson)
  }

  func elementImage(id: String) async throws -> Data {
    return try await PaperKitQueries.elementImage(markup, id: id)
  }

  func render(_ optionsJson: String) async throws -> Data {
    let request = try PaperKitRenderRequest(optionsJson, viewIsDark: false)
    return try await PaperKitQueries.render(markup, background: nil, request: request).data
  }

  func renderToFile(_ optionsJson: String) async throws -> [String: Any] {
    let request = try PaperKitRenderRequest(optionsJson, viewIsDark: false)
    let output = try await PaperKitQueries.render(markup, background: nil, request: request)
    return try request.encodeFile(output)
  }
}
#endif
