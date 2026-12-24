import React, {
  forwardRef,
  type MutableRefObject,
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Platform,
  requireNativeComponent,
  type NativeSyntheticEvent,
  type ViewProps,
} from 'react-native'
import { MunimPencilkit } from './native'
import { decodePencilSamples } from './samples'
import type {
  ApplePencilSampleBatch,
  PencilKitFeedbackKind,
  ApplePencilCoalescedTouchesData,
  ApplePencilData,
  ApplePencilDoubleTapData,
  ApplePencilEstimatedPropertiesData,
  ApplePencilHoverData,
  ApplePencilMotionData,
  ApplePencilPreferredSqueezeActionData,
  ApplePencilPredictedTouchesData,
  ApplePencilSqueezeData,
  PencilKitDrawingChangeEvent,
  PencilKitDrawingPhaseEvent,
  PencilKitDrawingSnapshotEvent,
  PencilKitAffineTransform,
  PencilKitConfig,
  PencilKitDrawingData,
  PencilKitErasePathOptions,
  PencilKitErasePathResult,
  PencilKitExportOptions,
  PencilKitExportResult,
  PencilKitGetDrawingOptions,
  PencilKitGetStrokesOptions,
  PencilKitHistoryEvent,
  PencilKitImportOptions,
  PencilKitRecognizedText,
  PencilKitRecognizeTextOptions,
  PencilKitRenderEvent,
  PencilKitRulerActiveEvent,
  PencilKitSearchTextOptions,
  PencilKitSelectionChangeEvent,
  PencilKitStroke,
  PencilKitTextSearchResult,
  PencilKitToolPickerAccessoryEvent,
  PencilKitToolPickerEvent,
  PencilKitToolPickerFrameEvent,
  PencilKitToolPickerItemEvent,
  PencilKitToolState,
  PencilKitToolStateInput,
  PencilKitViewport,
  PencilKitViewportInput,
} from './types'

type NativeEventPayload<T> = NativeSyntheticEvent<T>
type Listener<T> = (data: T) => void

interface ListenerEntry<T> {
  original: Listener<T>
  wrapped: Listener<T>
}

class ListenerRegistry<T extends { viewId?: number }> {
  private entries = new Set<ListenerEntry<T>>()

  emit(data: T): void {
    this.entries.forEach((entry) => entry.wrapped(data))
  }

  add(cb: Listener<T>, viewId?: number): () => void {
    const entry: ListenerEntry<T> = {
      original: cb,
      wrapped: (data) => {
        if (viewId == null || data.viewId === viewId) cb(data)
      },
    }
    this.entries.add(entry)
    return () => this.entries.delete(entry)
  }

  /** Removes every registration of `cb`, or all listeners when omitted. */
  remove(cb?: Listener<T>): void {
    if (cb == null) {
      this.entries.clear()
      return
    }
    for (const entry of Array.from(this.entries)) {
      if (entry.original === cb) this.entries.delete(entry)
    }
  }
}

class PencilKitEventBus {
  private applePencilListeners = new ListenerRegistry<ApplePencilData>()
  private drawingListeners = new ListenerRegistry<PencilKitDrawingChangeEvent>()
  private historyListeners = new ListenerRegistry<PencilKitHistoryEvent>()
  private toolPickerListeners = new ListenerRegistry<PencilKitToolPickerEvent>()
  private coalescedListeners =
    new ListenerRegistry<ApplePencilCoalescedTouchesData>()
  private predictedListeners =
    new ListenerRegistry<ApplePencilPredictedTouchesData>()
  private estimatedListeners =
    new ListenerRegistry<ApplePencilEstimatedPropertiesData>()
  private motionListeners = new ListenerRegistry<ApplePencilMotionData>()
  private hoverListeners = new ListenerRegistry<ApplePencilHoverData>()
  private squeezeListeners = new ListenerRegistry<ApplePencilSqueezeData>()
  private doubleTapListeners = new ListenerRegistry<ApplePencilDoubleTapData>()
  private preferredSqueezeActionListeners =
    new ListenerRegistry<ApplePencilPreferredSqueezeActionData>()

  emitApplePencil(data: ApplePencilData): void {
    this.applePencilListeners.emit(data)
  }
  emitDrawing(data: PencilKitDrawingChangeEvent): void {
    this.drawingListeners.emit(data)
  }
  emitHistory(data: PencilKitHistoryEvent): void {
    this.historyListeners.emit(data)
  }
  emitToolPicker(data: PencilKitToolPickerEvent): void {
    this.toolPickerListeners.emit(data)
  }
  emitCoalesced(data: ApplePencilCoalescedTouchesData): void {
    this.coalescedListeners.emit(data)
  }
  emitPredicted(data: ApplePencilPredictedTouchesData): void {
    this.predictedListeners.emit(data)
  }
  emitEstimated(data: ApplePencilEstimatedPropertiesData): void {
    this.estimatedListeners.emit(data)
  }
  emitMotion(data: ApplePencilMotionData): void {
    this.motionListeners.emit(data)
  }
  emitHover(data: ApplePencilHoverData): void {
    this.hoverListeners.emit(data)
  }
  emitSqueeze(data: ApplePencilSqueezeData): void {
    this.squeezeListeners.emit(data)
  }
  emitDoubleTap(data: ApplePencilDoubleTapData): void {
    this.doubleTapListeners.emit(data)
  }
  emitPreferredSqueezeAction(
    data: ApplePencilPreferredSqueezeActionData
  ): void {
    this.preferredSqueezeActionListeners.emit(data)
  }

  addApplePencil(cb: Listener<ApplePencilData>, viewId?: number): () => void {
    return this.applePencilListeners.add(cb, viewId)
  }
  addDrawing(
    cb: Listener<PencilKitDrawingChangeEvent>,
    viewId?: number
  ): () => void {
    return this.drawingListeners.add(cb, viewId)
  }
  addHistory(cb: Listener<PencilKitHistoryEvent>, viewId?: number): () => void {
    return this.historyListeners.add(cb, viewId)
  }
  addToolPicker(
    cb: Listener<PencilKitToolPickerEvent>,
    viewId?: number
  ): () => void {
    return this.toolPickerListeners.add(cb, viewId)
  }
  addCoalesced(
    cb: Listener<ApplePencilCoalescedTouchesData>,
    viewId?: number
  ): () => void {
    return this.coalescedListeners.add(cb, viewId)
  }
  addPredicted(
    cb: Listener<ApplePencilPredictedTouchesData>,
    viewId?: number
  ): () => void {
    return this.predictedListeners.add(cb, viewId)
  }
  addEstimated(
    cb: Listener<ApplePencilEstimatedPropertiesData>,
    viewId?: number
  ): () => void {
    return this.estimatedListeners.add(cb, viewId)
  }
  addMotion(cb: Listener<ApplePencilMotionData>, viewId?: number): () => void {
    return this.motionListeners.add(cb, viewId)
  }
  addHover(cb: Listener<ApplePencilHoverData>, viewId?: number): () => void {
    return this.hoverListeners.add(cb, viewId)
  }
  addSqueeze(
    cb: Listener<ApplePencilSqueezeData>,
    viewId?: number
  ): () => void {
    return this.squeezeListeners.add(cb, viewId)
  }
  addDoubleTap(
    cb: Listener<ApplePencilDoubleTapData>,
    viewId?: number
  ): () => void {
    return this.doubleTapListeners.add(cb, viewId)
  }
  addPreferredSqueezeAction(
    cb: Listener<ApplePencilPreferredSqueezeActionData>,
    viewId?: number
  ): () => void {
    return this.preferredSqueezeActionListeners.add(cb, viewId)
  }

  removeApplePencil(cb?: Listener<ApplePencilData>): void {
    this.applePencilListeners.remove(cb)
  }
  removeDrawing(cb?: Listener<PencilKitDrawingChangeEvent>): void {
    this.drawingListeners.remove(cb)
  }
  removeHistory(cb?: Listener<PencilKitHistoryEvent>): void {
    this.historyListeners.remove(cb)
  }
  removeToolPicker(cb?: Listener<PencilKitToolPickerEvent>): void {
    this.toolPickerListeners.remove(cb)
  }
  removeCoalesced(cb?: Listener<ApplePencilCoalescedTouchesData>): void {
    this.coalescedListeners.remove(cb)
  }
  removePredicted(cb?: Listener<ApplePencilPredictedTouchesData>): void {
    this.predictedListeners.remove(cb)
  }
  removeEstimated(cb?: Listener<ApplePencilEstimatedPropertiesData>): void {
    this.estimatedListeners.remove(cb)
  }
  removeMotion(cb?: Listener<ApplePencilMotionData>): void {
    this.motionListeners.remove(cb)
  }
  removeHover(cb?: Listener<ApplePencilHoverData>): void {
    this.hoverListeners.remove(cb)
  }
  removeSqueeze(cb?: Listener<ApplePencilSqueezeData>): void {
    this.squeezeListeners.remove(cb)
  }
  removeDoubleTap(cb?: Listener<ApplePencilDoubleTapData>): void {
    this.doubleTapListeners.remove(cb)
  }
  removePreferredSqueezeAction(
    cb?: Listener<ApplePencilPreferredSqueezeActionData>
  ): void {
    this.preferredSqueezeActionListeners.remove(cb)
  }

  clearApplePencil(): void {
    this.applePencilListeners.remove()
  }
  clearDrawing(): void {
    this.drawingListeners.remove()
  }
  clearHistory(): void {
    this.historyListeners.remove()
  }
  clearToolPicker(): void {
    this.toolPickerListeners.remove()
  }
  clearCoalesced(): void {
    this.coalescedListeners.remove()
  }
  clearPredicted(): void {
    this.predictedListeners.remove()
  }
  clearEstimated(): void {
    this.estimatedListeners.remove()
  }
  clearMotion(): void {
    this.motionListeners.remove()
  }
  clearHover(): void {
    this.hoverListeners.remove()
  }
  clearSqueeze(): void {
    this.squeezeListeners.remove()
  }
  clearDoubleTap(): void {
    this.doubleTapListeners.remove()
  }
  clearPreferredSqueezeAction(): void {
    this.preferredSqueezeActionListeners.remove()
  }
}

export const pencilKitEventBus = new PencilKitEventBus()

interface NativePencilKitViewProps extends ViewProps {
  viewId: number
  enableApplePencilData: boolean
  enableToolPicker: boolean
  enableHapticFeedback: boolean
  enableMotionTracking: boolean
  enableSqueezeInteraction: boolean
  enableDoubleTapInteraction: boolean
  enableHoverSupport: boolean
  onApplePencilData?: (event: NativeEventPayload<ApplePencilData>) => void
  onPencilKitDrawingChange?: (
    event: NativeEventPayload<PencilKitDrawingChangeEvent>
  ) => void
  onPencilKitDrawingSnapshot?: (
    event: NativeEventPayload<PencilKitDrawingSnapshotEvent>
  ) => void
  onPencilKitDrawingPhase?: (
    event: NativeEventPayload<PencilKitDrawingPhaseEvent>
  ) => void
  onPencilKitHistoryChange?: (
    event: NativeEventPayload<PencilKitHistoryEvent>
  ) => void
  onPencilKitToolPickerChange?: (
    event: NativeEventPayload<PencilKitToolPickerEvent>
  ) => void
  onPencilKitToolPickerItemChange?: (
    event: NativeEventPayload<PencilKitToolPickerItemEvent>
  ) => void
  onPencilKitToolPickerAccessoryPress?: (
    event: NativeEventPayload<PencilKitToolPickerAccessoryEvent>
  ) => void
  onPencilKitDidFinishRendering?: (
    event: NativeEventPayload<PencilKitRenderEvent>
  ) => void
  onPencilKitSelectionChange?: (
    event: NativeEventPayload<PencilKitSelectionChangeEvent>
  ) => void
  onPencilKitToolPickerFrameChange?: (
    event: NativeEventPayload<PencilKitToolPickerFrameEvent>
  ) => void
  onPencilKitRulerActiveChange?: (
    event: NativeEventPayload<PencilKitRulerActiveEvent>
  ) => void
  onPencilKitViewportChange?: (
    event: NativeEventPayload<PencilKitViewport>
  ) => void
  onApplePencilCoalescedTouches?: (
    event: NativeEventPayload<ApplePencilCoalescedTouchesData>
  ) => void
  onApplePencilPredictedTouches?: (
    event: NativeEventPayload<ApplePencilPredictedTouchesData>
  ) => void
  onApplePencilEstimatedProperties?: (
    event: NativeEventPayload<ApplePencilEstimatedPropertiesData>
  ) => void
  onApplePencilMotion?: (
    event: NativeEventPayload<ApplePencilMotionData>
  ) => void
  onApplePencilHover?: (event: NativeEventPayload<ApplePencilHoverData>) => void
  onApplePencilSqueeze?: (
    event: NativeEventPayload<ApplePencilSqueezeData>
  ) => void
  onApplePencilDoubleTap?: (
    event: NativeEventPayload<ApplePencilDoubleTapData>
  ) => void
  onApplePencilPreferredSqueezeAction?: (
    event: NativeEventPayload<ApplePencilPreferredSqueezeActionData>
  ) => void
}

const NativePencilKitView =
  Platform.OS === 'ios'
    ? requireNativeComponent<NativePencilKitViewProps>('PencilKitView')
    : null

/**
 * Imperative handle. Calls run in the order they are made (each waits for
 * the previous one), and the drawing/export/stroke calls run natively off
 * the JS thread.
 */
export interface PencilKitViewRef {
  getDrawing: (
    options?: PencilKitGetDrawingOptions
  ) => Promise<PencilKitDrawingData>
  setDrawing: (drawing: PencilKitDrawingData) => Promise<void>
  clearDrawing: () => Promise<void>
  undo: () => Promise<boolean>
  redo: () => Promise<boolean>
  canUndo: () => Promise<boolean>
  canRedo: () => Promise<boolean>
  startApplePencilCapture: () => Promise<void>
  stopApplePencilCapture: () => Promise<void>
  isApplePencilCaptureActive: () => Promise<boolean>
  exportDocument: (
    options: PencilKitExportOptions
  ) => Promise<PencilKitExportResult>
  importDocument: (options: PencilKitImportOptions) => Promise<void>
  setTool: (tool: PencilKitToolStateInput) => Promise<void>
  getTool: () => Promise<PencilKitToolState>
  setToolPickerVisible: (visible: boolean) => Promise<void>
  /** PencilKit engine only. See `PencilKitStroke` for the coordinate spaces. */
  getStrokes: (
    options?: PencilKitGetStrokesOptions
  ) => Promise<PencilKitStroke[]>
  /** Replaces every stroke. Undoable. PencilKit engine only. */
  setStrokes: (strokes: PencilKitStroke[]) => Promise<void>
  /** Adds strokes on top. Undoable. PencilKit engine only. */
  appendStrokes: (strokes: PencilKitStroke[]) => Promise<void>
  /** Removes strokes by index. Resolves the count removed. Undoable. */
  removeStrokes: (indices: number[]) => Promise<number>
  /**
   * Applies `transform` in canvas space to the strokes at `indices`.
   * Resolves the count changed. Undoable.
   */
  transformStrokes: (
    indices: number[],
    transform: PencilKitAffineTransform
  ) => Promise<number>
  /** iOS 27+: ids of the lasso-selected strokes. */
  getSelection: () => Promise<string[]>
  /** iOS 27+: selects the strokes with these ids (unknown ids are ignored). */
  setSelection: (strokeIds: string[]) => Promise<void>
  /** iOS 27+: erases along a path, splitting or trimming strokes. Undoable. */
  erasePath: (
    options: PencilKitErasePathOptions
  ) => Promise<PencilKitErasePathResult>
  /** iOS 27+: recognizes the handwriting in all (or some) strokes. */
  recognizeText: (
    options?: PencilKitRecognizeTextOptions
  ) => Promise<PencilKitRecognizedText>
  /** iOS 27+: finds `query` in the recognized handwriting. */
  searchText: (
    query: string,
    options?: PencilKitSearchTextOptions
  ) => Promise<PencilKitTextSearchResult[]>
  /** Raw `PKDrawing` archive bytes (no base64/JSON). PencilKit engine only. */
  getDrawingArchive: () => Promise<ArrayBuffer>
  /** Replaces the drawing with `PKDrawing` archive bytes. Not undoable. */
  setDrawingArchive: (archive: ArrayBuffer) => Promise<void>
  /** Adds a `PKDrawing` archive on top (`PKDrawing.append`). Undoable. */
  appendDrawing: (archive: ArrayBuffer) => Promise<void>
  /** Transforms the whole drawing in canvas space. Undoable. */
  transformDrawing: (transform: PencilKitAffineTransform) => Promise<void>
  /** Zoom scale, scroll position and visible part of the canvas. */
  getViewport: () => Promise<PencilKitViewport>
  setViewport: (viewport: PencilKitViewportInput) => Promise<void>
  /**
   * Plays feedback at `point` (view coordinates); Apple Pencil Pro plays it
   * in the pencil.
   */
  playFeedback: (
    kind: PencilKitFeedbackKind,
    point: { x: number; y: number }
  ) => Promise<void>
}

export interface PencilKitViewProps extends ViewProps {
  config?: PencilKitConfig
  onApplePencilData?: (data: ApplePencilData) => void
  onDrawingChange?: (event: PencilKitDrawingChangeEvent) => void
  onDrawingSnapshot?: (event: PencilKitDrawingSnapshotEvent) => void
  onDrawingBegin?: (event: PencilKitDrawingPhaseEvent) => void
  onDrawingEnd?: (event: PencilKitDrawingPhaseEvent) => void
  onHistoryChange?: (event: PencilKitHistoryEvent) => void
  onToolPickerChange?: (event: PencilKitToolPickerEvent) => void
  /** iOS 18+: the selected tool picker item changed (including custom items). */
  onToolPickerItemChange?: (event: PencilKitToolPickerItemEvent) => void
  /** iOS 18+: `config.toolPickerAccessoryItem` was tapped. */
  onToolPickerAccessoryPress?: (
    event: PencilKitToolPickerAccessoryEvent
  ) => void
  /** PencilKit finished rendering all visible content (`canvasViewDidFinishRendering`). */
  onDidFinishRendering?: (event: PencilKitRenderEvent) => void
  /** iOS 27+: the lasso selection changed. */
  onSelectionChange?: (event: PencilKitSelectionChangeEvent) => void
  /** The tool picker moved, docked, appeared or disappeared. */
  onToolPickerFrameChange?: (event: PencilKitToolPickerFrameEvent) => void
  /** The ruler was switched on or off in the tool picker. */
  onRulerActiveChange?: (event: PencilKitRulerActiveEvent) => void
  /** The canvas scrolled or zoomed, up to once per frame. */
  onViewportChange?: (viewport: PencilKitViewport) => void
  onApplePencilCoalescedTouches?: (
    data: ApplePencilCoalescedTouchesData
  ) => void
  onApplePencilPredictedTouches?: (
    data: ApplePencilPredictedTouchesData
  ) => void
  onApplePencilEstimatedProperties?: (
    data: ApplePencilEstimatedPropertiesData
  ) => void
  onApplePencilMotion?: (data: ApplePencilMotionData) => void
  onApplePencilHover?: (data: ApplePencilHoverData) => void
  onApplePencilSqueeze?: (data: ApplePencilSqueezeData) => void
  onApplePencilDoubleTap?: (data: ApplePencilDoubleTapData) => void
  onApplePencilPreferredSqueezeAction?: (
    data: ApplePencilPreferredSqueezeActionData
  ) => void
  onStylusViewToggleEraser?: (isOn: boolean) => void
  onStylusViewStartDrawing?: () => void
  onStylusViewEndDrawing?: () => void
  onViewReady?: (viewId: number) => void
  /**
   * Every Apple Pencil sample (coalesced, predicted, estimated updates) as a
   * zero-copy Float64 batch, about once per frame. Independent of
   * `enableApplePencilData` and capture state: providing it subscribes.
   */
  onPencilSamples?: (batch: ApplePencilSampleBatch) => void
  enableApplePencilData?: boolean
  enableToolPicker?: boolean
  enableHapticFeedback?: boolean
  enableMotionTracking?: boolean
  enableSqueezeInteraction?: boolean
  enableDoubleTapInteraction?: boolean
  enableHoverSupport?: boolean
}

function parseDrawingJson(raw: string): PencilKitDrawingData {
  return JSON.parse(raw) as PencilKitDrawingData
}

function parseStrokesJson(raw: string): PencilKitStroke[] {
  return (JSON.parse(raw) as { strokes: PencilKitStroke[] }).strokes
}

const noop = (): void => {}

function isViewNotFoundError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message.includes('viewNotFound(') ||
      error.message.includes('PencilKit view not found'))
  )
}

export const PencilKitView = forwardRef<PencilKitViewRef, PencilKitViewProps>(
  (props, ref: Ref<PencilKitViewRef>) => {
    const {
      style,
      config,
      onApplePencilData,
      onDrawingChange,
      onDrawingSnapshot,
      onDrawingBegin,
      onDrawingEnd,
      onHistoryChange,
      onToolPickerChange,
      onToolPickerItemChange,
      onToolPickerAccessoryPress,
      onDidFinishRendering,
      onSelectionChange,
      onToolPickerFrameChange,
      onRulerActiveChange,
      onViewportChange,
      onApplePencilCoalescedTouches,
      onApplePencilPredictedTouches,
      onApplePencilEstimatedProperties,
      onApplePencilMotion,
      onApplePencilHover,
      onApplePencilSqueeze,
      onApplePencilDoubleTap,
      onApplePencilPreferredSqueezeAction,
      onStylusViewToggleEraser,
      onStylusViewStartDrawing,
      onStylusViewEndDrawing,
      onViewReady,
      onPencilSamples,
      enableApplePencilData = false,
      enableToolPicker = true,
      enableHapticFeedback = false,
      enableMotionTracking = false,
      enableSqueezeInteraction = true,
      enableDoubleTapInteraction = true,
      enableHoverSupport = true,
      ...viewProps
    } = props

    const [viewId, setViewId] = useState<number | null>(null)
    const createdIdRef = useRef<number | null>(null) as MutableRefObject<
      number | null
    >
    const onViewReadyRef = useRef(onViewReady)

    useEffect(() => {
      onViewReadyRef.current = onViewReady
    }, [onViewReady])

    useEffect(() => {
      if (Platform.OS !== 'ios') return
      const id = MunimPencilkit.createPencilKitView()
      createdIdRef.current = id
      setViewId(id)
      onViewReadyRef.current?.(id)
      return () => {
        const createdId = createdIdRef.current
        createdIdRef.current = null

        if (createdId != null) {
          try {
            MunimPencilkit.destroyPencilKitView(createdId)
          } catch (error) {
            if (!isViewNotFoundError(error)) {
              throw error
            }
          }
        }
      }
    }, [])

    useEffect(() => {
      if (viewId == null || config == null) return
      MunimPencilkit.setPencilKitConfig(viewId, JSON.stringify(config))
    }, [viewId, config])

    // Subscribe once per view; the latest callback is read through a ref so
    // re-renders with a new inline function do not resubscribe natively.
    const onPencilSamplesRef = useRef(onPencilSamples)
    useEffect(() => {
      onPencilSamplesRef.current = onPencilSamples
    }, [onPencilSamples])
    const wantsPencilSamples = onPencilSamples != null
    useEffect(() => {
      if (viewId == null || !wantsPencilSamples) return
      const subscription = MunimPencilkit.addPencilSampleListener(
        viewId,
        (buffer) => onPencilSamplesRef.current?.(decodePencilSamples(buffer))
      )
      return () => {
        try {
          MunimPencilkit.removePencilSampleListener(subscription)
        } catch (error) {
          if (!isViewNotFoundError(error)) throw error
        }
      }
    }, [viewId, wantsPencilSamples])

    // Ref calls form one ordered queue: the async natives would otherwise let
    // a later synchronous call (e.g. undo) overtake an earlier setDrawing.
    const queueRef = useRef<Promise<void>>(Promise.resolve())

    useImperativeHandle(ref, () => {
      const run = <T,>(op: (id: number) => T | Promise<T>): Promise<T> => {
        const id = viewId
        if (id == null) {
          return Promise.reject(new Error('PencilKit view not ready'))
        }
        const task = () => op(id)
        const result = queueRef.current.then(task, task)
        queueRef.current = result.then(noop, noop)
        return result
      }

      return {
        getDrawing: (options?: PencilKitGetDrawingOptions) =>
          run(async (id) =>
            parseDrawingJson(
              await MunimPencilkit.getPencilKitDrawingAsync(
                id,
                JSON.stringify(options ?? {})
              )
            )
          ),
        setDrawing: (drawing: PencilKitDrawingData) =>
          run((id) =>
            MunimPencilkit.setPencilKitDrawingAsync(id, JSON.stringify(drawing))
          ),
        clearDrawing: () =>
          run((id) => MunimPencilkit.clearPencilKitDrawing(id)),
        undo: () => run((id) => MunimPencilkit.undoPencilKitDrawing(id)),
        redo: () => run((id) => MunimPencilkit.redoPencilKitDrawing(id)),
        canUndo: () => run((id) => MunimPencilkit.canUndoPencilKitDrawing(id)),
        canRedo: () => run((id) => MunimPencilkit.canRedoPencilKitDrawing(id)),
        startApplePencilCapture: () =>
          run((id) => MunimPencilkit.startApplePencilDataCapture(id)),
        stopApplePencilCapture: () =>
          run((id) => MunimPencilkit.stopApplePencilDataCapture(id)),
        isApplePencilCaptureActive: () =>
          run((id) => MunimPencilkit.isApplePencilDataCaptureActive(id)),
        exportDocument: (options: PencilKitExportOptions) =>
          run(
            async (id) =>
              JSON.parse(
                await MunimPencilkit.exportPencilKitDocumentAsync(
                  id,
                  JSON.stringify(options)
                )
              ) as PencilKitExportResult
          ),
        importDocument: (options: PencilKitImportOptions) =>
          run((id) =>
            MunimPencilkit.importPencilKitDocumentAsync(
              id,
              JSON.stringify(options)
            )
          ),
        setTool: (tool: PencilKitToolStateInput) =>
          run((id) =>
            MunimPencilkit.setPencilKitTool(id, JSON.stringify(tool))
          ),
        getTool: () =>
          run(
            (id) =>
              JSON.parse(
                MunimPencilkit.getPencilKitTool(id)
              ) as PencilKitToolState
          ),
        setToolPickerVisible: (visible: boolean) =>
          run((id) =>
            MunimPencilkit.setPencilKitToolPickerVisible(id, visible)
          ),
        getStrokes: (options?: PencilKitGetStrokesOptions) =>
          run(async (id) =>
            parseStrokesJson(
              options == null
                ? await MunimPencilkit.getPencilKitStrokes(id)
                : await MunimPencilkit.getPencilKitStrokesWithOptions(
                    id,
                    JSON.stringify(options)
                  )
            )
          ),
        setStrokes: (strokes: PencilKitStroke[]) =>
          run((id) =>
            MunimPencilkit.setPencilKitStrokes(id, JSON.stringify({ strokes }))
          ),
        appendStrokes: (strokes: PencilKitStroke[]) =>
          run((id) =>
            MunimPencilkit.appendPencilKitStrokes(
              id,
              JSON.stringify({ strokes })
            )
          ),
        removeStrokes: (indices: number[]) =>
          run((id) => MunimPencilkit.removePencilKitStrokes(id, indices)),
        transformStrokes: (
          indices: number[],
          transform: PencilKitAffineTransform
        ) =>
          run((id) =>
            MunimPencilkit.transformPencilKitStrokes(
              id,
              indices,
              JSON.stringify(transform)
            )
          ),
        getSelection: () =>
          run(
            async (id) =>
              (
                JSON.parse(await MunimPencilkit.getPencilKitSelection(id)) as {
                  strokeIds: string[]
                }
              ).strokeIds
          ),
        setSelection: (strokeIds: string[]) =>
          run((id) =>
            MunimPencilkit.setPencilKitSelection(
              id,
              JSON.stringify({ strokeIds })
            )
          ),
        erasePath: (options: PencilKitErasePathOptions) =>
          run(
            async (id) =>
              JSON.parse(
                await MunimPencilkit.erasePencilKitPath(
                  id,
                  JSON.stringify(options)
                )
              ) as PencilKitErasePathResult
          ),
        recognizeText: (options?: PencilKitRecognizeTextOptions) =>
          run(
            async (id) =>
              JSON.parse(
                await MunimPencilkit.recognizePencilKitText(
                  id,
                  JSON.stringify(options ?? {})
                )
              ) as PencilKitRecognizedText
          ),
        searchText: (query: string, options?: PencilKitSearchTextOptions) =>
          run(
            async (id) =>
              (
                JSON.parse(
                  await MunimPencilkit.searchPencilKitText(
                    id,
                    query,
                    JSON.stringify(options ?? {})
                  )
                ) as { results: PencilKitTextSearchResult[] }
              ).results
          ),
        getDrawingArchive: () =>
          run((id) => MunimPencilkit.getPencilKitDrawingArchive(id)),
        setDrawingArchive: (archive: ArrayBuffer) =>
          run((id) => MunimPencilkit.setPencilKitDrawingArchive(id, archive)),
        appendDrawing: (archive: ArrayBuffer) =>
          run((id) =>
            MunimPencilkit.appendPencilKitDrawingArchive(id, archive)
          ),
        transformDrawing: (transform: PencilKitAffineTransform) =>
          run((id) =>
            MunimPencilkit.transformPencilKitDrawing(
              id,
              JSON.stringify(transform)
            )
          ),
        getViewport: () =>
          run(
            async (id) =>
              JSON.parse(
                await MunimPencilkit.getPencilKitViewport(id)
              ) as PencilKitViewport
          ),
        setViewport: (viewport: PencilKitViewportInput) =>
          run((id) =>
            MunimPencilkit.setPencilKitViewport(id, JSON.stringify(viewport))
          ),
        playFeedback: (
          kind: PencilKitFeedbackKind,
          point: { x: number; y: number }
        ) =>
          run((id) =>
            MunimPencilkit.playPencilKitFeedback(id, kind, point.x, point.y)
          ),
      }
    }, [viewId])

    const callbacks = useMemo(
      () => ({
        onApplePencilData: (event: NativeEventPayload<ApplePencilData>) => {
          const data = event.nativeEvent
          onApplePencilData?.(data)
          pencilKitEventBus.emitApplePencil(data)

          if (data.action === 'drawingStarted') onStylusViewStartDrawing?.()
          if (data.action === 'drawingEnded') onStylusViewEndDrawing?.()
          if (typeof data.isEraserOn === 'boolean') {
            onStylusViewToggleEraser?.(data.isEraserOn)
          }
        },
        onPencilKitDrawingChange: (
          event: NativeEventPayload<PencilKitDrawingChangeEvent>
        ) => {
          const data = event.nativeEvent
          onDrawingChange?.(data)
          pencilKitEventBus.emitDrawing(data)
        },
        onPencilKitDrawingSnapshot: (
          event: NativeEventPayload<PencilKitDrawingSnapshotEvent>
        ) => {
          onDrawingSnapshot?.(event.nativeEvent)
        },
        onPencilKitDrawingPhase: (
          event: NativeEventPayload<PencilKitDrawingPhaseEvent>
        ) => {
          const data = event.nativeEvent
          if (data.phase === 'began') onDrawingBegin?.(data)
          if (data.phase === 'ended') onDrawingEnd?.(data)
        },
        onPencilKitHistoryChange: (
          event: NativeEventPayload<PencilKitHistoryEvent>
        ) => {
          const data = event.nativeEvent
          onHistoryChange?.(data)
          pencilKitEventBus.emitHistory(data)
        },
        onPencilKitToolPickerChange: (
          event: NativeEventPayload<PencilKitToolPickerEvent>
        ) => {
          const data = event.nativeEvent
          onToolPickerChange?.(data)
          pencilKitEventBus.emitToolPicker(data)
        },
        onPencilKitToolPickerItemChange: (
          event: NativeEventPayload<PencilKitToolPickerItemEvent>
        ) => {
          onToolPickerItemChange?.(event.nativeEvent)
        },
        onPencilKitToolPickerAccessoryPress: (
          event: NativeEventPayload<PencilKitToolPickerAccessoryEvent>
        ) => {
          onToolPickerAccessoryPress?.(event.nativeEvent)
        },
        onPencilKitDidFinishRendering: (
          event: NativeEventPayload<PencilKitRenderEvent>
        ) => {
          onDidFinishRendering?.(event.nativeEvent)
        },
        onPencilKitSelectionChange: (
          event: NativeEventPayload<PencilKitSelectionChangeEvent>
        ) => {
          onSelectionChange?.(event.nativeEvent)
        },
        onPencilKitToolPickerFrameChange: (
          event: NativeEventPayload<PencilKitToolPickerFrameEvent>
        ) => {
          onToolPickerFrameChange?.(event.nativeEvent)
        },
        onPencilKitRulerActiveChange: (
          event: NativeEventPayload<PencilKitRulerActiveEvent>
        ) => {
          onRulerActiveChange?.(event.nativeEvent)
        },
        onPencilKitViewportChange: (
          event: NativeEventPayload<PencilKitViewport>
        ) => {
          onViewportChange?.(event.nativeEvent)
        },
        onApplePencilCoalescedTouches: (
          event: NativeEventPayload<ApplePencilCoalescedTouchesData>
        ) => {
          const data = event.nativeEvent
          onApplePencilCoalescedTouches?.(data)
          pencilKitEventBus.emitCoalesced(data)
        },
        onApplePencilPredictedTouches: (
          event: NativeEventPayload<ApplePencilPredictedTouchesData>
        ) => {
          const data = event.nativeEvent
          onApplePencilPredictedTouches?.(data)
          pencilKitEventBus.emitPredicted(data)
        },
        onApplePencilEstimatedProperties: (
          event: NativeEventPayload<ApplePencilEstimatedPropertiesData>
        ) => {
          const data = event.nativeEvent
          onApplePencilEstimatedProperties?.(data)
          pencilKitEventBus.emitEstimated(data)
        },
        onApplePencilMotion: (
          event: NativeEventPayload<ApplePencilMotionData>
        ) => {
          const data = event.nativeEvent
          onApplePencilMotion?.(data)
          pencilKitEventBus.emitMotion(data)
        },
        onApplePencilHover: (
          event: NativeEventPayload<ApplePencilHoverData>
        ) => {
          const data = event.nativeEvent
          onApplePencilHover?.(data)
          pencilKitEventBus.emitHover(data)
        },
        onApplePencilSqueeze: (
          event: NativeEventPayload<ApplePencilSqueezeData>
        ) => {
          const data = event.nativeEvent
          onApplePencilSqueeze?.(data)
          pencilKitEventBus.emitSqueeze(data)
        },
        onApplePencilDoubleTap: (
          event: NativeEventPayload<ApplePencilDoubleTapData>
        ) => {
          const data = event.nativeEvent
          onApplePencilDoubleTap?.(data)
          pencilKitEventBus.emitDoubleTap(data)
        },
        onApplePencilPreferredSqueezeAction: (
          event: NativeEventPayload<ApplePencilPreferredSqueezeActionData>
        ) => {
          const data = event.nativeEvent
          onApplePencilPreferredSqueezeAction?.(data)
          pencilKitEventBus.emitPreferredSqueezeAction(data)
        },
      }),
      [
        onApplePencilData,
        onDrawingChange,
        onDrawingSnapshot,
        onDrawingBegin,
        onDrawingEnd,
        onHistoryChange,
        onToolPickerChange,
        onToolPickerItemChange,
        onToolPickerAccessoryPress,
        onDidFinishRendering,
        onSelectionChange,
        onToolPickerFrameChange,
        onRulerActiveChange,
        onViewportChange,
        onApplePencilCoalescedTouches,
        onApplePencilPredictedTouches,
        onApplePencilEstimatedProperties,
        onApplePencilMotion,
        onApplePencilHover,
        onApplePencilSqueeze,
        onApplePencilDoubleTap,
        onApplePencilPreferredSqueezeAction,
        onStylusViewStartDrawing,
        onStylusViewEndDrawing,
        onStylusViewToggleEraser,
      ]
    )

    if (viewId == null || NativePencilKitView == null) return null

    return (
      <NativePencilKitView
        {...viewProps}
        style={style}
        viewId={viewId}
        enableApplePencilData={enableApplePencilData}
        enableToolPicker={enableToolPicker}
        enableHapticFeedback={enableHapticFeedback}
        enableMotionTracking={enableMotionTracking}
        enableSqueezeInteraction={enableSqueezeInteraction}
        enableDoubleTapInteraction={enableDoubleTapInteraction}
        enableHoverSupport={enableHoverSupport}
        onApplePencilData={callbacks.onApplePencilData}
        onPencilKitDrawingChange={callbacks.onPencilKitDrawingChange}
        onPencilKitDrawingSnapshot={callbacks.onPencilKitDrawingSnapshot}
        onPencilKitDrawingPhase={callbacks.onPencilKitDrawingPhase}
        onPencilKitHistoryChange={callbacks.onPencilKitHistoryChange}
        onPencilKitToolPickerChange={callbacks.onPencilKitToolPickerChange}
        onPencilKitToolPickerItemChange={
          onToolPickerItemChange
            ? callbacks.onPencilKitToolPickerItemChange
            : undefined
        }
        onPencilKitToolPickerAccessoryPress={
          onToolPickerAccessoryPress
            ? callbacks.onPencilKitToolPickerAccessoryPress
            : undefined
        }
        // Rendering finishes often; only cross the bridge when someone listens.
        onPencilKitDidFinishRendering={
          onDidFinishRendering
            ? callbacks.onPencilKitDidFinishRendering
            : undefined
        }
        onPencilKitSelectionChange={
          onSelectionChange ? callbacks.onPencilKitSelectionChange : undefined
        }
        onPencilKitToolPickerFrameChange={
          onToolPickerFrameChange
            ? callbacks.onPencilKitToolPickerFrameChange
            : undefined
        }
        onPencilKitRulerActiveChange={
          onRulerActiveChange
            ? callbacks.onPencilKitRulerActiveChange
            : undefined
        }
        onPencilKitViewportChange={
          onViewportChange ? callbacks.onPencilKitViewportChange : undefined
        }
        onApplePencilCoalescedTouches={callbacks.onApplePencilCoalescedTouches}
        onApplePencilPredictedTouches={callbacks.onApplePencilPredictedTouches}
        onApplePencilEstimatedProperties={
          callbacks.onApplePencilEstimatedProperties
        }
        onApplePencilMotion={callbacks.onApplePencilMotion}
        onApplePencilHover={callbacks.onApplePencilHover}
        onApplePencilSqueeze={callbacks.onApplePencilSqueeze}
        onApplePencilDoubleTap={callbacks.onApplePencilDoubleTap}
        onApplePencilPreferredSqueezeAction={
          callbacks.onApplePencilPreferredSqueezeAction
        }
      />
    )
  }
)

PencilKitView.displayName = 'PencilKitView'
