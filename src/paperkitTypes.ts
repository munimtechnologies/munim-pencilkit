import type {
  PencilKitAffineTransform,
  PencilKitInkType,
  PencilKitRect,
  PencilKitStroke,
  PencilKitToolItem,
  PencilKitToolState,
} from './types'

/**
 * Binary input: bytes, or a URI to read them from (`file:`, `data:`, `http(s):`
 * or a bundled asset's `Image.resolveAssetSource(...).uri`).
 */
export type PaperKitSource = ArrayBuffer | { uri: string }

export type PaperKitFeature =
  | 'images'
  | 'stickers'
  | 'loupes'
  | 'links'
  | 'shapeFills'
  | 'shapeStrokes'
  | 'shapeOpacity'
  | 'text'
  | 'drawing'

export type PaperKitShapeType =
  | 'rectangle'
  | 'roundedRectangle'
  | 'ellipse'
  | 'line'
  | 'chatBubble'
  | 'regularPolygon'
  | 'star'
  | 'arrowShape'

/** Arrowheads a line may have: none, one end, or both ends. */
export type PaperKitLineMarkers = 'plain' | 'single' | 'double'

export type PaperKitFeatureSetName = 'latest' | 'version1' | 'empty'

/**
 * What people can add (`FeatureSet`). A name, or changes to a named set.
 * Content that is already in a document is not removed; see
 * `removeUnsupportedContent`.
 */
export type PaperKitFeatureSetInput =
  | PaperKitFeatureSetName
  | {
      /** Default `latest`. */
      base?: PaperKitFeatureSetName
      include?: PaperKitFeature[]
      exclude?: PaperKitFeature[]
      /** Replaces the allowed shapes. */
      shapes?: PaperKitShapeType[]
      /** Replaces the allowed inks. */
      inks?: PencilKitInkType[]
      /** Replaces the allowed line markers. */
      lineMarkers?: PaperKitLineMarkers[]
      /** Above 1 allows HDR colors on HDR displays. 1 to 64. */
      colorMaximumLinearExposure?: number
    }

export interface PaperKitFeatureSet {
  contentVersion: number
  features: PaperKitFeature[]
  shapes: PaperKitShapeType[]
  inks: PencilKitInkType[]
  lineMarkers: PaperKitLineMarkers[]
  colorMaximumLinearExposure: number
}

export interface PaperKitCapabilities extends Partial<PaperKitFeatureSet> {
  /** iOS 26 at runtime, in an app built with the iOS 26 SDK (Xcode 26). */
  supported: boolean
  minimumIOSVersion: '26.0'
  /** iOS 27 (Xcode 27): `getElements`, `updateElement` and the other id-based calls. */
  elements: boolean
  /** iOS 27: the `adornments` prop. */
  adornments: boolean
  /** iOS 27: `getSelection` / `setSelection`. */
  selectionIds: boolean
  /** iOS 27: every `scroll` option. iOS 26.1 has `scroll.indicators` only. */
  scrollConfiguration: boolean
  /** `setData` input size, in bytes. */
  maxDataBytes?: number
}

export interface PaperKitTextStyle {
  /** Default 17. */
  fontSize?: number
  /** An installed font or family name. Default: the system font. */
  fontFamily?: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
  /** #RRGGBB or #RRGGBBAA. */
  color?: string
  alignment?: 'left' | 'center' | 'right' | 'justified' | 'natural'
}

export interface PaperKitTextRun extends PaperKitTextStyle {
  text: string
}

/** What people may do to an element (iOS 27+). */
export type PaperKitInteraction =
  'rotate' | 'resize' | 'delete' | 'move' | 'style' | 'select'

export type PaperKitInteractions = 'all' | 'readOnly' | PaperKitInteraction[]

/**
 * A shape with its parameters (iOS 27+). Points are in the unit space of the
 * element's frame: (0, 0) is its top-left corner and (1, 1) its bottom-right.
 * Omitted parameters keep PaperKit's defaults.
 */
export type PaperKitShape =
  | { type: 'rectangle' | 'roundedRectangle'; cornerRadius?: number }
  | { type: 'ellipse' }
  | {
      type: 'line'
      start?: { x: number; y: number }
      control?: { x: number; y: number } | null
      end?: { x: number; y: number }
    }
  | {
      type: 'chatBubble'
      tailLocation?: { x: number; y: number }
      tailAngle?: number
    }
  | { type: 'regularPolygon'; sides?: number }
  | { type: 'star'; points?: number; innerRadius?: number }
  | { type: 'arrowShape'; cornerPoint?: { x: number; y: number } }

/**
 * Where to insert. Without `x` and `y` PaperKit picks a free spot in the
 * visible area (documents without a view: the center); without a size, a
 * default for the kind of element.
 */
export interface PaperKitInsertFrame {
  x?: number
  y?: number
  width?: number
  height?: number
}

interface PaperKitInsertOptions {
  frame?: PaperKitInsertFrame
  /** Radians. */
  rotation?: number
  /** iOS 27+; ignored before. */
  interactions?: PaperKitInteractions
}

export interface PaperKitInsertShapeOptions extends PaperKitInsertOptions {
  /** Default `rectangle`. Shape parameters need iOS 27; ignored before. */
  shape?: PaperKitShapeType | PaperKitShape
  /** #RRGGBB or #RRGGBBAA; null for none. */
  fillColor?: string | null
  /** Default: black when there is no fill, else none. */
  strokeColor?: string | null
  lineWidth?: number
  /** iOS 27+; ignored before. */
  opacity?: number
  /** Text inside the shape. iOS 27+; ignored before. */
  text?: string | PaperKitTextRun[]
  textStyle?: PaperKitTextStyle
}

export interface PaperKitInsertLineOptions {
  from: { x: number; y: number }
  to: { x: number; y: number }
  /** Default black. */
  strokeColor?: string
  /** Default 3. */
  lineWidth?: number
  /** Arrowhead at `from`. */
  startMarker?: boolean
  /** Arrowhead at `to`. */
  endMarker?: boolean
}

export interface PaperKitInsertTextBoxOptions {
  text: string | PaperKitTextRun[]
  textStyle?: PaperKitTextStyle
  frame?: PaperKitInsertFrame
  /** Radians. */
  rotation?: number
}

export interface PaperKitInsertImageOptions extends PaperKitInsertOptions {
  /** iOS 27+; ignored before. */
  opacity?: number
  /** iOS 27+: the visible part of the image, in unit coordinates (a crop). */
  contentsBounds?: PencilKitRect
  /** iOS 27+; ignored before. */
  accessibilityDescription?: string
}

export interface PaperKitInsertLinkOptions extends PaperKitInsertOptions {
  url: string
}

export interface PaperKitInsertLoupeOptions extends Omit<
  PaperKitInsertOptions,
  'rotation'
> {
  /** Default 1.5. */
  magnification?: number
  strokeColor?: string | null
  lineWidth?: number
}

interface PaperKitElementBase {
  /** Stable across edits, saving and loading. */
  id: string
  /** In canvas coordinates, before rotation. */
  frame: PencilKitRect
  /** Everything the element draws, including rotation and line width. */
  renderFrame: PencilKitRect
  /** Radians. */
  rotation: number
  interactions: PaperKitInteraction[]
}

/** Shapes, lines and text boxes (a text box is a shape with only text). */
export interface PaperKitShapeElement extends PaperKitElementBase {
  type: 'shape'
  shape: PaperKitShape
  fillColor: string | null
  strokeColor: string | null
  lineWidth: number
  opacity: number
  startMarker: boolean
  endMarker: boolean
  text: string
  textRuns: PaperKitTextRun[]
  /** Dimensions that grow with the text. */
  autoresizing: Array<'width' | 'height'>
}

export interface PaperKitImageElement extends PaperKitElementBase {
  type: 'image'
  opacity: number
  /** The visible part of the image, in unit coordinates. */
  contentsBounds: PencilKitRect
  /** EXIF orientation, 1 to 8. */
  orientation: number
  accessibilityDescription: string | null
}

export interface PaperKitLinkElement extends PaperKitElementBase {
  type: 'link'
  url: string
}

export interface PaperKitLoupeElement extends PaperKitElementBase {
  type: 'loupe'
  magnification: number
  strokeColor: string | null
  lineWidth: number
}

export interface PaperKitStrokeElement extends PaperKitElementBase {
  type: 'stroke'
  /** `PKStroke.id`. */
  strokeId: string
  /** With `getElements({ includeStrokes: true })`. */
  stroke?: PencilKitStroke
}

/** An element kind added by a newer iOS than this package knows. */
export interface PaperKitUnknownElement extends PaperKitElementBase {
  type: 'unknown'
}

export type PaperKitElement =
  | PaperKitShapeElement
  | PaperKitImageElement
  | PaperKitLinkElement
  | PaperKitLoupeElement
  | PaperKitStrokeElement
  | PaperKitUnknownElement

/**
 * Changes for `updateElement`. Each element type accepts its own keys (see
 * `PaperKitElement`); a key it does not have rejects.
 */
export interface PaperKitElementChanges {
  frame?: PencilKitRect
  rotation?: number
  /** Applied after `frame` and `rotation`. */
  transform?: PencilKitAffineTransform
  interactions?: PaperKitInteractions
  shape?: PaperKitShapeType | PaperKitShape
  fillColor?: string | null
  /** Shapes, loupes, and strokes (their ink color). */
  strokeColor?: string | null
  lineWidth?: number
  opacity?: number
  startMarker?: boolean
  endMarker?: boolean
  text?: string | PaperKitTextRun[]
  /** Base style for `text`. */
  textStyle?: PaperKitTextStyle
  autoresizing?: Array<'width' | 'height'>
  contentsBounds?: PencilKitRect
  orientation?: number
  accessibilityDescription?: string | null
  url?: string
  magnification?: number
}

export interface PaperKitGetElementsOptions {
  /** Only these elements. */
  ids?: string[]
  /** Fill `stroke` on stroke elements (can be large). */
  includeStrokes?: boolean
}

export interface PaperKitMarkupInfo {
  bounds: PencilKitRect
  /** The area the content covers. */
  contentFrame: PencilKitRect
  /** What the content needs from a viewer. */
  featureSet: PaperKitFeatureSet
  /** iOS 27+. */
  elementCount?: number
  /** iOS 27+. */
  backgroundColor?: string | null
}

export interface PaperKitRenderOptions {
  /**
   * Default `png`. `pdf` keeps text, shapes and a PDF background as vectors;
   * PaperKit draws ink into it as images.
   */
  format?: 'png' | 'jpeg' | 'pdf'
  /** `bounds` (default), `content`, or a rectangle in canvas coordinates. */
  region?: 'bounds' | 'content' | PencilKitRect
  /** Pixels per point for png and jpeg. 0.05 to 8, default 1. */
  scale?: number
  /** jpeg only, 0 to 1. Default 0.9. */
  quality?: number
  /** Painted first. Default: the document's background color, else none. */
  backgroundColor?: string
  /** How adaptive colors render. `view` follows the view. Default `light`. */
  appearance?: 'light' | 'dark' | 'view'
  rightToLeft?: boolean
  /** Include the view's `background` and the document color. Default true. */
  includeBackground?: boolean
}

export interface PaperKitRenderedFile {
  /** In the app's temporary directory. */
  fileUrl: string
  mimeType: string
  byteLength: number
  /** Pixels, or points for pdf. */
  width: number
  height: number
}

/**
 * Editing calls shared by `PaperKitView`'s ref and `createPaperKitDocument`.
 * Calls run in order. On a view each edit is one undo step. Inserting calls
 * resolve the new elements' ids (iOS 27+; empty before).
 */
export interface PaperKitMarkupMethods {
  /** The document as bytes, to store and load again with `setData`. */
  getData: () => Promise<ArrayBuffer>
  /** Replaces the document. On a view this also clears undo. */
  setData: (data: ArrayBuffer) => Promise<void>
  getInfo: () => Promise<PaperKitMarkupInfo>
  /** The document's text (typed and handwritten) for a search index. */
  getIndexableContent: () => Promise<string | null>

  insertShape: (options?: PaperKitInsertShapeOptions) => Promise<string[]>
  insertLine: (options: PaperKitInsertLineOptions) => Promise<string[]>
  insertTextBox: (options: PaperKitInsertTextBoxOptions) => Promise<string[]>
  insertImage: (
    image: PaperKitSource,
    options?: PaperKitInsertImageOptions
  ) => Promise<string[]>
  /** iOS 27+. Rejects when the OS refuses the element. */
  insertLink: (options: PaperKitInsertLinkOptions) => Promise<string[]>
  /** iOS 27+. Rejects when the OS refuses the element. */
  insertLoupe: (options?: PaperKitInsertLoupeOptions) => Promise<string[]>
  appendStrokes: (strokes: PencilKitStroke[]) => Promise<string[]>
  /** Adds a `PKDrawing` archive (`PencilKitView`'s `getDrawingArchive()`). */
  appendDrawing: (archive: ArrayBuffer) => Promise<string[]>
  /** Adds another document's content. */
  appendMarkup: (data: ArrayBuffer) => Promise<string[]>

  /** Transforms all content. */
  transformContent: (transform: PencilKitAffineTransform) => Promise<void>
  setBounds: (bounds: PencilKitRect) => Promise<void>
  /** iOS 27+. */
  setBackgroundColor: (color: string | null) => Promise<void>
  /** Removes what `featureSet` does not allow. */
  removeUnsupportedContent: (
    featureSet: PaperKitFeatureSetInput
  ) => Promise<void>

  /** iOS 27+. Back to front: ink comes after (above) everything else. */
  getElements: (
    options?: PaperKitGetElementsOptions
  ) => Promise<PaperKitElement[]>
  /** iOS 27+. PNG bytes of an image element. */
  getElementImage: (id: string) => Promise<ArrayBuffer>
  /** iOS 27+. */
  updateElement: (id: string, changes: PaperKitElementChanges) => Promise<void>
  /** iOS 27+. */
  replaceElementImage: (id: string, image: PaperKitSource) => Promise<void>
  /** iOS 27+. Unknown ids are ignored. */
  removeElements: (ids: string[]) => Promise<void>
  /**
   * iOS 27+. `ids` lists every element, back to front. PaperKit always keeps
   * ink above the other elements, so strokes only change places with strokes.
   */
  reorderElements: (ids: string[]) => Promise<void>

  render: (options?: PaperKitRenderOptions) => Promise<ArrayBuffer>
  renderToFile: (
    options?: PaperKitRenderOptions
  ) => Promise<PaperKitRenderedFile>
}

export type PaperKitAxis = 'none' | 'horizontal' | 'vertical' | 'both'

export interface PaperKitInsets {
  top?: number
  left?: number
  bottom?: number
  right?: number
}

/** iOS 27+ (`scrollConfiguration`), except `indicators` (iOS 26.1+). */
export interface PaperKitScrollOptions {
  /** Visible scroll indicators. */
  indicators?: PaperKitAxis
  bounces?: PaperKitAxis
  alwaysBounces?: PaperKitAxis
  bouncesZoom?: boolean
  enabled?: boolean
  directionalLock?: boolean
  scrollsToTop?: boolean
  contentInset?: PaperKitInsets
  contentInsetAdjustment?: 'automatic' | 'scrollableAxes' | 'never' | 'always'
  verticalIndicatorInsets?: PaperKitInsets
  horizontalIndicatorInsets?: PaperKitInsets
}

/** What people mark up: an image or a PDF page, drawn under the markup. */
export type PaperKitBackground = {
  /** 1-based PDF page. Default 1. */
  page?: number
  /** In canvas coordinates. Default: the image or page size at (0, 0). */
  frame?: PencilKitRect
} & ({ uri: string } | { data: ArrayBuffer })

/**
 * iOS 27+: an image pinned to the canvas that is not part of the document,
 * such as a comment pin.
 */
export interface PaperKitAdornment {
  id: string
  /** In canvas coordinates. */
  location: { x: number; y: number }
  /** SF Symbol. Without it or `imageBase64`, PaperKit's default pin. */
  systemImage?: string
  tintColor?: string
  /** Size of the symbol. */
  size?: { width: number; height: number }
  imageBase64?: string
  /** `MarkupAdornment.ImageConfiguration`'s `alignmentAnchor`. */
  alignmentAnchor?: { x: number; y: number }
  /** Default false. */
  draggable?: boolean
  /** Keeps a dragged adornment inside this area. */
  dragBounds?: PencilKitRect
  /** Default false: the image keeps its size on screen. */
  scalesWithZoom?: boolean
}

/** An extra row in the insertion menu. */
export interface PaperKitInsertMenuAction {
  id: string
  title: string
  systemImage?: string
}

export interface PaperKitHistoryEvent {
  /** Counts changes since the view was created. */
  revision: number
  canUndo: boolean
  canRedo: boolean
}

export interface PaperKitSelectionEvent {
  hasSelection: boolean
  /** iOS 27+: the selected elements. */
  ids?: string[]
}

export interface PaperKitViewport {
  /** The visible part of the canvas, in canvas coordinates. */
  visibleFrame: PencilKitRect
  /** iOS 27+. */
  zoomScale?: number
}

export interface PaperKitToolEvent {
  /** Absent for tools without a `PKTool`, such as custom items. */
  tool?: PencilKitToolState
  itemIdentifier?: string
  itemType?: PencilKitToolItem['type'] | 'unknown'
}
