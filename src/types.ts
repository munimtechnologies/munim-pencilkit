export interface ApplePencilData {
  pressure?: number
  altitude?: number
  azimuth?: number
  azimuthUnitVector?: { x: number; y: number }
  force?: number
  maximumPossibleForce?: number
  perpendicularForce?: number
  rollAngle?: number
  timestamp: number
  location?: { x: number; y: number }
  previousLocation?: { x: number; y: number }
  preciseLocation?: { x: number; y: number }
  isApplePencil?: boolean
  phase?: 'began' | 'moved' | 'ended' | 'cancelled'
  hasPreciseLocation?: boolean
  estimatedProperties?: string[]
  estimatedPropertiesExpectingUpdates?: string[]
  velocity?: number
  acceleration?: number
  action?: 'drawingStarted' | 'drawingEnded'
  isEraserOn?: boolean
  viewId?: number
  isPredicted?: boolean
  isEstimated?: boolean
  timestampClock?: 'systemUptime'
  preciseLocationAvailable?: boolean
}

export interface ApplePencilCoalescedTouchesData {
  viewId: number
  touches: ApplePencilData[]
  timestamp: number
}

export interface ApplePencilPredictedTouchesData {
  viewId: number
  touches: ApplePencilData[]
  timestamp: number
}

export interface ApplePencilEstimatedPropertiesData {
  viewId: number
  touchId: number
  updatedProperties: string[]
  newData: ApplePencilData
  timestamp: number
}

export interface ApplePencilMotionData {
  viewId: number
  rollAngle: number
  pitchAngle: number
  yawAngle: number
  timestamp: number
  source: 'deviceMotion'
  timestampClock: 'systemUptime'
}

export interface ApplePencilHoverData {
  viewId: number
  /**
   * Hover gesture phase. `ended`/`cancelled` fire once when the pencil leaves
   * hover range; their pose fields are not meaningful.
   */
  phase?: 'began' | 'changed' | 'ended' | 'cancelled'
  location: { x: number; y: number }
  altitude: number
  azimuth: number
  azimuthUnitVector: { x: number; y: number }
  zOffset?: number
  rollAngle?: number
  timestamp: number
}

import type { PaperKitCapabilities } from './paperkitTypes'
import type { ApplePencilPreferredAction } from './specs/munim-pencilkit.nitro'

export type {
  ApplePencilPreferences,
  ApplePencilPreferredAction,
  PencilKitFeedbackKind,
} from './specs/munim-pencilkit.nitro'

/** `kind` of a decoded Apple Pencil sample. */
export type ApplePencilSampleKind =
  /** A real sample (every coalesced sample, in order). */
  | 'sample'
  /** UIKit's prediction past the latest real sample; replace on the next batch. */
  | 'predicted'
  /** A later, more precise value for an earlier sample (same `estimationUpdateIndex`). */
  | 'estimatedUpdate'

/** One Apple Pencil sample from `addPencilSampleListener` / `onPencilSamples`. */
export interface ApplePencilSample {
  kind: ApplePencilSampleKind
  phase: 'began' | 'moved' | 'ended' | 'cancelled'
  /** Seconds, `systemUptime` clock (same as UITouch). */
  timestamp: number
  /** View coordinates. */
  x: number
  y: number
  preciseX: number
  preciseY: number
  force: number
  maximumPossibleForce: number
  /** `force / maximumPossibleForce`, 0 when unknown. */
  pressure: number
  /** Radians, 0 = flat, pi/2 = perpendicular. */
  altitude: number
  /** Radians, in view coordinates. */
  azimuth: number
  azimuthUnitVector: { x: number; y: number }
  /** Radians (barrel roll, Apple Pencil Pro; 0 otherwise). */
  rollAngle: number
  /** Properties that are estimates (`force`, `azimuth`, `altitude`, `location`). */
  estimatedProperties: string[]
  /** Estimated properties that will get an `estimatedUpdate` later. */
  estimatedPropertiesExpectingUpdates: string[]
  /** Matches an `estimatedUpdate` to its sample; -1 when not tracked. */
  estimationUpdateIndex: number
}

/**
 * A batch of samples, zero-copy over the native buffer. `samples` holds
 * `count` records of `stride` Float64 values; use the `PENCIL_SAMPLE_FIELD`
 * offsets to read them without allocating, or `toArray()` for objects.
 */
export interface ApplePencilSampleBatch {
  viewId: number
  count: number
  stride: number
  samples: Float64Array
  toArray: () => ApplePencilSample[]
}

export interface ApplePencilSqueezeData {
  viewId: number
  phase: 'began' | 'changed' | 'ended' | 'cancelled'
  timestamp: number
  preferredAction: ApplePencilPreferredAction
  hoverPose?: {
    location: { x: number; y: number }
    zOffset: number
    azimuth: number
    azimuthUnitVector: { x: number; y: number }
    altitude: number
    rollAngle: number
  }
}

export interface ApplePencilDoubleTapData {
  viewId: number
  phase: 'ended'
  timestamp: number
  preferredAction: ApplePencilPreferredAction
  hoverPose?: {
    location: { x: number; y: number }
    zOffset: number
    azimuth: number
    azimuthUnitVector: { x: number; y: number }
    altitude: number
    rollAngle: number
  }
}

export interface ApplePencilPreferredSqueezeActionData {
  viewId: number
  preferredAction: ApplePencilPreferredAction
}

export type SqueezeEraserBehavior =
  'alwaysOn' | 'switchEraserOnly' | 'toggle' | 'none'

export type CustomStylusRenderMode = 'incremental' | 'replay'

export type CustomStylusEraserMode = 'clear' | 'paint'

/**
 * One control point of a stroke path (`PKStrokePoint`), in stroke space:
 * apply the stroke's `transform` to get canvas coordinates.
 *
 * `pressure` and `timestamp` are the legacy names; native output fills them
 * with `force` and `timeOffset`. On input every field except `location` is
 * optional and falls back to: `timeOffset` = `timestamp` minus the first
 * point's `timestamp` (else 0), `size` = the stroke `width`, `opacity` 1,
 * `force` = `pressure` (else 1), `azimuth` 0, `altitude` pi/2,
 * `secondaryScale` 1.
 */
export interface PencilKitPoint {
  location: { x: number; y: number }
  pressure: number
  azimuth: number
  altitude: number
  timestamp: number
  /** Seconds since the stroke started. */
  timeOffset?: number
  size?: { width: number; height: number }
  opacity?: number
  force?: number
  /** iOS 17+ ink-specific scale (e.g. watercolor, fountain pen). */
  secondaryScale?: number
  /** iOS 26+ ink threshold (reed pen). Ignored on older iOS. */
  threshold?: number
  /** iOS 27+ sideways jitter of the ink at this point. Ignored on older iOS. */
  lateralJitter?: number
}

export interface PencilKitTool {
  type: 'pen' | 'pencil' | 'marker' | 'eraser' | 'lasso'
  width: number
  color: string
}

/** Row-major 2D affine transform (`CGAffineTransform`). */
export interface PencilKitAffineTransform {
  a: number
  b: number
  c: number
  d: number
  tx: number
  ty: number
}

/**
 * A PencilKit stroke. The legacy fields (`points`, `tool`, `color`, `width`)
 * are always present in native output; the rest round-trip `PKStroke`
 * exactly. `tool.type` only distinguishes pen/pencil/marker (other inks
 * report `pen`), so `ink.inkType` is authoritative. `width` is the mean point
 * width; PencilKit itself stores width per point in `size`.
 *
 * On input the ink comes from `ink.inkType`, then `tool.type`, else `pen`;
 * the color from `ink.color`, then `color`, then `tool.color`.
 */
export interface PencilKitStroke {
  points: PencilKitPoint[]
  tool: PencilKitTool
  color: string
  width: number
  ink?: { inkType: PencilKitInkType; color: string }
  /** Maps `points` into canvas space. Identity when omitted. */
  transform?: PencilKitAffineTransform
  /** Clip mask as SVG path data (absolute M/L/Q/C/Z), in stroke space. */
  mask?: string
  /** Seed for ink texture randomness (UInt32). Random when omitted. */
  randomSeed?: number
  /** Milliseconds since the Unix epoch. */
  creationDate?: number
  /** Output only: the rendered bounds in canvas space. */
  renderBounds?: PencilKitRect
  /** Output only: the PKContentVersion this stroke needs. */
  requiredContentVersion?: number
  /**
   * iOS 27+: the stroke's stable id (`PKStroke.id`, a UUID string). It
   * survives edits and undo, and is what selection, erasing and handwriting
   * recognition refer to. `setStrokes`/`appendStrokes` keep it, except that a
   * duplicate of an id already on the canvas (or earlier in the same call)
   * gets a new one. Absent before iOS 27, and ignored on input there.
   */
  id?: string
  /** iOS 27+: the stroke path's own id (`PKStrokePath.id`). */
  pathId?: string
  /** iOS 27+: strokes with the same render group id render as one group. */
  renderGroupId?: string
  /** iOS 27+: per-stroke render state (needs PKContentVersion 5). */
  renderState?: { grainOffset?: { x: number; y: number } }
  /**
   * iOS 27+: the path's curve as SVG path data (absolute M/L/Q/C/Z) in stroke
   * space. In output, only with `getStrokes({ includeBezierPaths: true })`
   * (`PKStrokePath.bezierRepresentation`). In input, used to build the stroke
   * when `points` is empty, with `width` as its width; rejected before iOS 27.
   */
  bezierPath?: string
  /**
   * Output only, with `getStrokes({ interpolate })`: points along the curve
   * PencilKit draws, in stroke space (`points` are only its control points).
   */
  interpolatedPoints?: PencilKitPoint[]
}

export interface PencilKitGetStrokesOptions {
  /** iOS 27+: fill each stroke's `bezierPath`. Ignored on older iOS. */
  includeBezierPaths?: boolean
  /**
   * Fill each stroke's `interpolatedPoints`: one point every `step` points of
   * length (`distance`, the default), seconds (`time`) or control points
   * (`parametric`).
   */
  interpolate?: { by?: 'distance' | 'time' | 'parametric'; step: number }
}

/** What part of the canvas is visible. Canvas coordinates unless noted. */
export interface PencilKitViewport {
  viewId: number
  zoomScale: number
  /** The scroll position, in view points (canvas coordinates x `zoomScale`). */
  contentOffset: { x: number; y: number }
  contentSize: { width: number; height: number }
  visibleFrame: PencilKitRect
}

/** Input for `setViewport`. `zoomScale` is applied before `contentOffset`. */
export interface PencilKitViewportInput {
  /** Clamped to `minimumZoomScale`...`maximumZoomScale`. */
  zoomScale?: number
  /** In view points. */
  contentOffset?: { x: number; y: number }
  animated?: boolean
}

export interface PencilKitToolPickerFrameEvent {
  viewId: number
  visible: boolean
  /**
   * The part of the view the tool picker covers. Empty when the picker floats
   * or is hidden; it docks at the bottom in compact widths.
   */
  obscuredFrame: PencilKitRect
}

export interface PencilKitRulerActiveEvent {
  viewId: number
  active: boolean
}

/** A point of an eraser path: `{ x, y }` or a stroke point. Canvas space. */
export type PencilKitErasePathPoint =
  | { x: number; y: number; size?: { width: number; height: number } }
  | (Partial<PencilKitPoint> & { location: { x: number; y: number } })

/** iOS 27+: `PKDrawing.erasePath`. */
export interface PencilKitErasePathOptions {
  /** The eraser's path, in canvas space. At least one point. */
  points: PencilKitErasePathPoint[]
  /** Eraser diameter in points, for points without a `size`. Default 20. */
  width?: number
  /** Optional clip mask for the eraser, as SVG path data. */
  mask?: string
  /** Maps `points` into canvas space. Identity when omitted. */
  transform?: PencilKitAffineTransform
}

export interface PencilKitErasePathResult {
  /** False when the path touched no ink (nothing was added to undo). */
  changed: boolean
  strokeCountBefore: number
  /** Can be higher than before: erasing through a stroke splits it. */
  strokeCountAfter: number
}

/** iOS 27+: `PKStrokeRecognizer`. */
export interface PencilKitRecognizeTextOptions {
  /** Recognize only these strokes (ids from `getStrokes`). Default: all. */
  strokeIds?: string[]
  /**
   * BCP-47 language identifiers, most preferred first (e.g. `['en', 'fr']`).
   * Default: the user's languages. See `getRecognitionInfo()`.
   */
  preferredLanguages?: string[]
  /** Also return `indexableContent` (all candidate text, for search indexes). */
  includeIndexableContent?: boolean
}

export interface PencilKitRecognizedText {
  /** The recognized text, or null when nothing was recognized. */
  text: string | null
  /** The languages the recognizer used. */
  languages: string[]
  recognitionVersion: number
  indexableContent?: string | null
}

export interface PencilKitSearchTextOptions {
  fullWordsOnly?: boolean
  caseMatchingOnly?: boolean
  preferredLanguages?: string[]
}

export interface PencilKitTextSearchResult {
  /** The strokes that make up the match. */
  strokeIds: string[]
  /** The match's bounds in canvas space. */
  bounds: PencilKitRect
}

export interface PencilKitRecognitionInfo {
  /** True on iOS 27+ (app built with the iOS 27 SDK). */
  supported: boolean
  /** BCP-47 identifiers PencilKit can recognize. Empty when unsupported. */
  supportedLanguages: string[]
  /** Changes when Apple updates the recognition model. Null when unsupported. */
  recognitionVersion: number | null
}

/** iOS 27+: the lasso selection changed (by the user or `setSelection`). */
export interface PencilKitSelectionChangeEvent {
  viewId: number
  revision: number
  strokeIds: string[]
}

/** PKContentVersion: 1 (iOS 14 inks), 2 (iOS 17 inks), 3 (iOS 17.5 fountain pen), 4 (iOS 26 reed), 5 (iOS 27 render state). */
export type PencilKitContentVersion = 1 | 2 | 3 | 4 | 5 | 'latest'

export interface PencilKitGetDrawingOptions {
  /**
   * Fill `strokes` in the result. Defaults to the view's
   * `config.includeStrokesInDrawing` (false).
   */
  includeStrokes?: boolean
}

/**
 * A drawing snapshot. `strokes` is only filled when requested
 * (`includeStrokesInDrawing` / `getDrawing({ includeStrokes: true })`).
 *
 * When passed to `setDrawing`, `dataBase64` (the PKDrawing archive) wins;
 * without it a non-empty `strokes` array is used instead.
 */
export interface PencilKitDrawingData {
  strokes: PencilKitStroke[]
  bounds: {
    x: number
    y: number
    width: number
    height: number
  }
  dataBase64?: string
  imageBase64?: string
  /** PencilKit engine only: the PKContentVersion needed to render this drawing. */
  requiredContentVersion?: number
}

/** iOS 18+ custom tool picker items (`PKToolPicker(toolItems:)`). */
export type PencilKitToolItem =
  | {
      type: 'ink'
      inkType: PencilKitInkType
      color?: string
      width?: number
      /** iOS 26+: nib angle in radians, for inks that have one (reed). */
      azimuth?: number
      identifier?: string
      allowsColorSelection?: boolean
    }
  /** The system's own tool set, to extend it with other items. */
  | { type: 'systemDefaults' }
  | { type: 'eraser'; eraserType?: PencilKitEraserType; width?: number }
  | { type: 'lasso' }
  | { type: 'ruler' }
  | { type: 'scribble' }
  | {
      /**
       * App-defined tool. PencilKit does not draw with it: listen to
       * `onToolPickerItemChange` and handle input yourself.
       */
      type: 'custom'
      identifier: string
      name: string
      /** SF Symbol name for the picker image. Defaults to `pencil.tip`. */
      systemImage?: string
      defaultColor?: string
      defaultWidth?: number
      allowsColorSelection?: boolean
      controls?: Array<'width' | 'opacity'>
      /** The widths offered in the tool's popover, each with an SF Symbol. */
      widthVariants?: Array<{ width: number; systemImage: string }>
    }

export interface PencilKitToolPickerAccessoryItem {
  /** SF Symbol name. Falls back to `title` as a text button. */
  systemImage?: string
  title?: string
  /** Echoed back in `onToolPickerAccessoryPress`. */
  identifier?: string
}

export interface PencilKitToolPickerItemEvent {
  viewId: number
  identifier: string
  itemType:
    'ink' | 'eraser' | 'lasso' | 'ruler' | 'scribble' | 'custom' | 'unknown'
  /**
   * True when the event is for the item that was already selected (for
   * example its color or width changed) rather than a switch to another item.
   */
  reselected: boolean
  /** Built-in items. */
  selectedTool?: PencilKitToolState
  /** Custom items. */
  color?: string
  width?: number
}

export interface PencilKitToolPickerAccessoryEvent {
  viewId: number
  identifier: string
}

export interface PencilKitRenderEvent {
  viewId: number
  revision: number
  timestamp: number
  timestampClock: 'systemUptime'
}

export interface PencilKitConfig {
  allowsFingerDrawing: boolean
  allowsPencilOnlyDrawing: boolean
  isRulerActive: boolean
  drawingPolicy: 'default' | 'anyInput' | 'pencilOnly'
  enableApplePencilData?: boolean
  enableToolPicker?: boolean
  enableHapticFeedback?: boolean
  enableMotionTracking?: boolean
  enableSqueezeInteraction?: boolean
  enableDoubleTapInteraction?: boolean
  enableHoverSupport?: boolean
  useCustomStylusView?: boolean
  squeezeEraserBehavior?: SqueezeEraserBehavior
  customStylusRenderMode?: CustomStylusRenderMode
  customStylusEraserMode?: CustomStylusEraserMode
  customStylusOpaqueCanvas?: boolean
  customStylusSurfaceColor?: string
  showHoverPreview?: boolean
  strokeColor?: string
  baseLineWidth?: number
  /**
   * Emits `onDrawingSnapshot` after drawing settles. Omit or use 0 to disable
   * automatic serialization.
   */
  snapshotDebounceMs?: number
  /**
   * Minimum time between `onDrawingChange` / `onHistoryChange` events, in ms.
   * The first change is sent at once and the last one in a burst is never
   * dropped (leading + trailing), so `revision` can skip values. Bursts come
   * from erasing, lasso moves, undo/redo and stroke edits. Default 32; 0 sends
   * every change.
   */
  drawingChangeThrottleMs?: number
  /**
   * PencilKit engine: pinch-to-zoom range (`UIScrollView` zoom scales).
   * Both default to 1 (no zoom). Panning a zoomed canvas also needs
   * `scrollEnabled: true`. Strokes and exports stay in canvas coordinates.
   */
  minimumZoomScale?: number
  maximumZoomScale?: number
  /**
   * Lets the PencilKit canvas scroll and bounce on its own. `PKCanvasView` is
   * a `UIScrollView`, so when this is on, one-finger pans are consumed by the
   * canvas and never reach a parent React Native `ScrollView`, even with
   * `drawingPolicy: 'pencilOnly'`. Defaults to false so the surrounding
   * layout owns scrolling; set true to restore PencilKit's built-in panning.
   */
  scrollEnabled?: boolean
  /**
   * Fill `strokes` in `getDrawing()` results and `onDrawingSnapshot` events.
   * Off by default: strokes can be many times larger than the archive.
   */
  includeStrokesInDrawing?: boolean
  /**
   * Highest PKContentVersion new strokes may use (iOS 17+), applied to the
   * canvas and tool picker. Inks that need a newer version are hidden or
   * downgraded. Clamped to what the OS supports; `null` restores `latest`.
   */
  maximumSupportedContentVersion?: PencilKitContentVersion | null
  /**
   * iOS 18+: builds the tool picker from these items instead of the system
   * set. Ignored on iOS 17. `null` restores the default picker. Changing the
   * items recreates the picker.
   */
  toolItems?: PencilKitToolItem[] | null
  /** iOS 18+: a button at the end of the tool picker. `null` removes it. */
  toolPickerAccessoryItem?: PencilKitToolPickerAccessoryItem | null
  /**
   * iOS 26+: the tool picker color picker's maximum linear exposure
   * (`PKToolPicker.colorMaximumLinearExposure`). Values above 1 let people
   * pick HDR ink colors on HDR displays. Clamped to 1...64; `null` restores
   * the system default. Ignored on older iOS.
   */
  toolPickerColorMaximumLinearExposure?: number | null
  /**
   * Whether showing the tool picker may make the canvas first responder
   * (required for the picker to appear). Defaults to true, but focus is only
   * taken when the picker goes from hidden to shown and never from a focused
   * text input. With false, the picker appears when the user starts drawing
   * or on `setToolPickerVisible(true)`.
   */
  autoFocusToolPicker?: boolean
  /** Light or dark tool picker chrome. Default: the app's appearance. */
  toolPickerAppearance?: 'light' | 'dark' | 'system' | null
  /**
   * The appearance the picker's ink colors are shown for. Use `light` when the
   * canvas always has light paper, even in dark mode.
   */
  toolPickerInkAppearance?: 'light' | 'dark' | 'system' | null
  /** Show the picker's "Draw with Finger" switch. Default true. */
  toolPickerShowsDrawingPolicyControls?: boolean
  /**
   * Saves and restores the picker's state (selected tool, colors, position)
   * under this name. Pickers with the same name share it.
   */
  toolPickerStateAutosaveName?: string
  /** iOS 18+: false makes the canvas read-only without hiding it. Default true. */
  drawingEnabled?: boolean
  /**
   * PencilKit engine: the canvas size in points, when larger than the view.
   * Needs `scrollEnabled: true` to pan.
   */
  contentSize?: { width: number; height: number }
  /**
   * False stops Scribble from turning pencil strokes that start on the canvas,
   * near a text field, into text. Default true (the system decides).
   */
  allowsScribble?: boolean
  /** Custom stylus engine: max undo (and redo) entries. Default 20. */
  customStylusHistoryLimit?: number
  /**
   * Custom stylus engine: memory budget for undo + redo bitmaps, in MB.
   * Default 96. The newest undo entry is always kept.
   */
  customStylusHistoryMemoryMB?: number
}

export type PencilKitDocumentFormat = 'archive' | 'png' | 'jpeg' | 'pdf'
export type PencilKitDocumentOutput = 'base64' | 'fileUrl'
export type PencilKitCropMode = 'drawingBounds' | 'canvas' | 'custom'

export interface PencilKitRect {
  x: number
  y: number
  width: number
  height: number
}

export interface PencilKitExportOptions {
  version: 1
  format: PencilKitDocumentFormat
  output?: PencilKitDocumentOutput
  crop?: PencilKitCropMode
  cropRect?: PencilKitRect
  scale?: number
  backgroundColor?: string
  quality?: number
  /**
   * Light/dark rendering of the ink (PencilKit adapts black/white ink to the
   * interface style). `view` uses the canvas's current style. Default `light`.
   */
  appearance?: 'light' | 'dark' | 'view'
}

export interface PencilKitExportResult {
  version: 1
  format: PencilKitDocumentFormat
  output: PencilKitDocumentOutput
  mimeType: string
  byteLength: number
  /**
   * png/jpeg: pixels (points x `scale`). pdf: page size in points; the page
   * holds a raster image rendered at `scale` (PencilKit has no vector export).
   * archive: drawing bounds in points.
   */
  width?: number
  height?: number
  /** PencilKit engine only: the PKContentVersion needed to render the drawing. */
  requiredContentVersion?: number
  dataBase64?: string
  fileUrl?: string
}

export interface PencilKitImportOptions {
  version: 1
  format: 'archive' | 'png' | 'jpeg'
  input: PencilKitDocumentOutput
  dataBase64?: string
  fileUrl?: string
}

export type PencilKitInkType =
  | 'pen'
  | 'pencil'
  | 'marker'
  | 'monoline'
  | 'fountainPen'
  | 'watercolor'
  | 'crayon'
  /** iOS 26+. Check `getCapabilities().tools.ink` before selecting it. */
  | 'reed'

export type PencilKitEraserType = 'bitmap' | 'vector'

export type PencilKitToolState =
  | {
      type: 'ink'
      inkType: PencilKitInkType
      color: string
      width: number
      /** iOS 26+: nib angle in radians, for inks that have one (reed). */
      azimuth?: number
    }
  | { type: 'eraser'; eraserType?: PencilKitEraserType; width?: number }
  | { type: 'lasso' }

/**
 * Input for `setTool`. On iOS 18+ `itemIdentifier` selects that tool picker
 * item; otherwise the first item of the same kind is selected.
 */
export type PencilKitToolStateInput = PencilKitToolState & {
  itemIdentifier?: string
}

export interface PencilKitHistoryEvent {
  viewId: number
  revision: number
  canUndo: boolean
  canRedo: boolean
}

export interface PencilKitDrawingChangeEvent extends PencilKitHistoryEvent {
  dirty: boolean
  bounds: PencilKitRect
}

export interface PencilKitDrawingPhaseEvent extends PencilKitHistoryEvent {
  phase: 'began' | 'ended'
  timestamp: number
  timestampClock: 'systemUptime'
}

export interface PencilKitDrawingSnapshotEvent {
  viewId: number
  revision: number
  drawing: PencilKitDrawingData
}

export interface PencilKitToolPickerEvent {
  viewId: number
  visible: boolean
  selectedTool: PencilKitToolState
}

export interface PencilKitCapabilities {
  platform: 'ios' | 'android' | 'other'
  supported: boolean
  minimumIOSVersion: string
  /** Runtime OS version (iOS only). */
  osVersion?: string
  documentVersion: 1
  documentFormats: PencilKitDocumentFormat[]
  outputKinds: PencilKitDocumentOutput[]
  importFormats: Array<'archive' | 'png' | 'jpeg'>
  tools: {
    ink: PencilKitInkType[]
    eraser: PencilKitEraserType[]
    lasso: boolean
    toolPicker: boolean
    /** iOS 18+: `config.toolItems` is supported. */
    toolItems?: boolean
    /** PencilKit's width range and default for each ink, in points. */
    inkWidths?: Partial<
      Record<
        PencilKitInkType,
        { minimum: number; maximum: number; default: number }
      >
    >
  }
  telemetry: {
    pencilTouches: boolean
    predictedTouches: boolean
    coalescedTouches: boolean
    hover: boolean
    squeeze: boolean
    barrelRoll: boolean
    pencilMotion: false
    deviceMotion: boolean
  }
  /** Stroke read/write APIs are available. */
  strokes?: boolean
  /**
   * Newer PencilKit features. The iOS 27 ones need iOS 27 at runtime and an
   * app built with the iOS 27 SDK; the matching calls reject otherwise.
   */
  features?: {
    /** iOS 27: `PencilKitStroke.id` / `pathId` / `renderGroupId` / `renderState`. */
    strokeIds: boolean
    /** iOS 27: `getSelection` / `setSelection`. */
    selection: boolean
    /** iOS 27: `onSelectionChange`. */
    selectionChangeEvents: boolean
    /** iOS 27: `erasePath`. */
    erasePath: boolean
    /** iOS 27: `getStrokes({ includeBezierPaths: true })`. */
    bezierPaths: boolean
    /** iOS 27: `recognizeText` / `searchText`. */
    handwritingRecognition: boolean
    /** iOS 26: `config.toolPickerColorMaximumLinearExposure`. */
    toolPickerHDRColors: boolean
    /** `getDrawingArchive` / `setDrawingArchive` (ArrayBuffer). */
    binaryArchive?: boolean
    /** `addPencilSampleListener` / `onPencilSamples`. */
    pencilSampleStream?: boolean
    /** `playFeedback` (Apple Pencil Pro haptics). */
    pencilFeedback?: boolean
    /** `config.minimumZoomScale` / `maximumZoomScale`. */
    zoom?: boolean
    /** `getViewport` / `setViewport` / `onViewportChange` / `config.contentSize`. */
    viewport?: boolean
    /** iOS 18: `config.drawingEnabled`. */
    drawingEnabled?: boolean
    /** `getStrokes({ interpolate })`. */
    interpolatedPoints?: boolean
    /** iOS 27: strokes built from `bezierPath`. */
    strokesFromBezierPath?: boolean
    /** iOS 26: `azimuth` on ink tools. */
    inkAzimuth?: boolean
  }
  /** PaperKit (`PaperKitView`, `createPaperKitDocument`). */
  paperKit?: PaperKitCapabilities
  /** Highest PKContentVersion the OS can render. */
  contentVersion?: { maximum: number }
  /** Native import/export size limits, in bytes/pixels (iOS only). */
  limits?: {
    maxJSONUTF8Bytes: number
    maxBase64EncodedBytes: number
    maxBase64DecodedBytes: number
    maxImageDimension: number
    maxImagePixelCount: number
    maxStrokes?: number
    maxStrokePoints?: number
    /** `setDrawingArchive` input size. */
    maxArchiveBytes?: number
  }
}
