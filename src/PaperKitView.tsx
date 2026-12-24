import React, {
  forwardRef,
  type ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { Platform, requireNativeComponent, type ViewProps } from 'react-native'
import { NitroModules } from 'react-native-nitro-modules'
import {
  createMarkupMethods,
  createPaperKitQueue,
  PaperKitUtils,
  readPaperKitSource,
} from './paperkit'
import type {
  PaperKitAdornment,
  PaperKitBackground,
  PaperKitFeatureSetInput,
  PaperKitHistoryEvent,
  PaperKitInsertMenuAction,
  PaperKitMarkupMethods,
  PaperKitScrollOptions,
  PaperKitSelectionEvent,
  PaperKitToolEvent,
  PaperKitViewport,
} from './paperkitTypes'
import type { PaperKitCanvas } from './specs/paperkit.nitro'
import type {
  PencilKitRect,
  PencilKitToolItem,
  PencilKitToolState,
  PencilKitToolStateInput,
} from './types'

const NativePaperKitView =
  Platform.OS === 'ios'
    ? requireNativeComponent<ViewProps & { canvasId: number }>('PaperKitView')
    : null

/**
 * Imperative handle of `PaperKitView`. Calls made before the view is ready
 * wait for it.
 */
export interface PaperKitViewRef extends PaperKitMarkupMethods {
  undo: () => Promise<boolean>
  redo: () => Promise<boolean>
  getHistory: () => Promise<PaperKitHistoryEvent>
  /** The selected content as markup bytes (for `appendMarkup`), or null. */
  getSelectedMarkup: () => Promise<ArrayBuffer | null>
  /** iOS 27+: ids of the selected elements. */
  getSelection: () => Promise<string[]>
  /**
   * iOS 27+. PaperKit drops the selection while an ink tool is active, so call
   * `setTool({ type: 'lasso' })` first.
   */
  setSelection: (ids: string[]) => Promise<void>
  setTool: (tool: PencilKitToolStateInput) => Promise<void>
  getTool: () => Promise<PencilKitToolState>
  setToolPickerVisible: (visible: boolean) => Promise<void>
  /** Opens PaperKit's insertion menu, pointing at `sourceRect` (view coordinates). */
  showInsertMenu: (options?: { sourceRect?: PencilKitRect }) => Promise<void>
  dismissInsertMenu: () => Promise<void>
  getViewport: () => Promise<PaperKitViewport>
  /** Scrolls to `visibleFrame`, or sets `zoomScale` (iOS 27+). */
  setViewport: (
    viewport: Partial<PaperKitViewport> & { animated?: boolean }
  ) => Promise<void>
  /** Where PaperKit would put new content of this size, near `frame`. */
  getSuggestedFrame: (frame: PencilKitRect) => Promise<PencilKitRect>
  /** iOS 27+: an adornment's frame in view coordinates, or null. */
  getAdornmentFrame: (id: string) => Promise<PencilKitRect | null>
}

export interface PaperKitViewProps extends ViewProps {
  /** A document from `getData()`, loaded once when the view is created. */
  initialData?: ArrayBuffer
  /** The image or PDF page to mark up. */
  background?: PaperKitBackground | null
  /** Canvas size. Default: the background's size, else the view's. */
  contentSize?: { width: number; height: number }
  /** False makes the document read-only and hides the tool picker. Default true. */
  editable?: boolean
  /** What a finger does. Apple Pencil always uses the tool. Default `drawing`. */
  touchMode?: 'drawing' | 'selection'
  /** What a mouse or trackpad does. Default `selection`. */
  pointerTouchMode?: 'drawing' | 'selection'
  /** Let PaperKit switch fingers between drawing and selecting by itself. */
  touchAutomaticallyDraws?: boolean
  rulerActive?: boolean
  /** Zoom scales people can pinch to. */
  zoomRange?: { min?: number; max?: number }
  /** What people can add. Changing it recreates the canvas and clears undo. */
  featureSet?: PaperKitFeatureSetInput
  /** Default true. */
  toolPickerVisible?: boolean
  /** Replaces the tool picker's items. */
  toolItems?: PencilKitToolItem[]
  /**
   * Whether showing the tool picker takes focus, which it needs to appear.
   * Never takes it from a focused text input. Default true.
   */
  autoFocus?: boolean
  /** The tool picker's "+" button, which opens the insertion menu. Default true. */
  insertButton?: boolean
  insertMenuActions?: PaperKitInsertMenuAction[]
  scroll?: PaperKitScrollOptions
  adornments?: PaperKitAdornment[]
  /** Minimum time between `onMarkupChange` events. Default 32. */
  changeThrottleMs?: number
  /** Rendered where PaperKit is unavailable (iOS before 26, Android). */
  fallback?: ReactNode

  onReady?: () => void
  /** The document changed, by the user or by a call. Read it with `getData()`. */
  onMarkupChange?: (event: PaperKitHistoryEvent) => void
  onSelectionChange?: (event: PaperKitSelectionEvent) => void
  onDrawingBegin?: () => void
  /** Scrolling or zooming, up to once per frame. */
  onViewportChange?: (viewport: PaperKitViewport) => void
  onToolChange?: (event: PaperKitToolEvent) => void
  onToolPickerVisibilityChange?: (event: { visible: boolean }) => void
  onInsertMenuAction?: (event: { id: string }) => void
  /** iOS 27+. */
  onAdornmentPress?: (event: { id: string }) => void
  /** iOS 27+: a drag ended here. Update the `adornments` prop to match. */
  onAdornmentMove?: (event: {
    id: string
    location: { x: number; y: number }
  }) => void
  /** Invalid props, or `initialData` / `background` that could not be loaded. */
  onError?: (error: Error) => void
}

/** Native event types and the props that receive them. */
const EVENT_PROPS = {
  markupChange: 'onMarkupChange',
  selectionChange: 'onSelectionChange',
  drawingBegin: 'onDrawingBegin',
  viewportChange: 'onViewportChange',
  toolChange: 'onToolChange',
  toolPickerVisibilityChange: 'onToolPickerVisibilityChange',
  insertMenuAction: 'onInsertMenuAction',
  adornmentPress: 'onAdornmentPress',
  adornmentMove: 'onAdornmentMove',
} as const

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: Error) => void
}

const createDeferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  promise.catch(() => undefined)
  return { promise, resolve, reject }
}

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(String(error))

const Canvas = forwardRef<PaperKitViewRef, PaperKitViewProps>((props, ref) => {
  const {
    initialData,
    background,
    contentSize,
    editable,
    touchMode,
    pointerTouchMode,
    touchAutomaticallyDraws,
    rulerActive,
    zoomRange,
    featureSet,
    toolPickerVisible,
    toolItems,
    autoFocus,
    insertButton,
    insertMenuActions,
    scroll,
    adornments,
    changeThrottleMs,
    fallback: _fallback,
    onReady: _onReady,
    onMarkupChange: _onMarkupChange,
    onSelectionChange: _onSelectionChange,
    onDrawingBegin: _onDrawingBegin,
    onViewportChange,
    onToolChange: _onToolChange,
    onToolPickerVisibilityChange: _onToolPickerVisibilityChange,
    onInsertMenuAction: _onInsertMenuAction,
    onAdornmentPress: _onAdornmentPress,
    onAdornmentMove: _onAdornmentMove,
    onError: _onError,
    ...viewProps
  } = props

  // Callbacks and one-time props are read when needed, so new inline
  // functions do not cross to native.
  const propsRef = useRef(props)
  useEffect(() => {
    propsRef.current = props
  })
  const reportError = useRef((error: unknown) =>
    propsRef.current.onError?.(toError(error))
  ).current

  const [canvas, setCanvas] = useState<PaperKitCanvas | null>(null)
  const readyRef = useRef(createDeferred<PaperKitCanvas>())
  const queueRef = useRef(createPaperKitQueue())
  // The canvas of the current mount. State can still hold a disposed one when
  // effects run again (StrictMode).
  const activeRef = useRef<PaperKitCanvas | null>(null)
  const layoutRef = useRef(createDeferred<void>())

  useEffect(() => {
    const created =
      NitroModules.createHybridObject<PaperKitCanvas>('PaperKitCanvas')
    let disposed = false
    activeRef.current = created
    const layout = layoutRef.current
    created.setEventListener((type, payloadJson) => {
      if (type === 'layout') layout.resolve()
      const prop = EVENT_PROPS[type as keyof typeof EVENT_PROPS]
      if (disposed || prop == null) return
      const callback = propsRef.current[prop] as
        ((event: unknown) => void) | undefined
      callback?.(JSON.parse(payloadJson))
    })
    setCanvas(created)
    return () => {
      disposed = true
      activeRef.current = null
      // Calls still waiting reject; a remount (StrictMode) starts over.
      readyRef.current.reject(new Error('PaperKitView was unmounted'))
      readyRef.current = createDeferred()
      queueRef.current = createPaperKitQueue()
      layoutRef.current = createDeferred()
      created.teardown()
    }
  }, [])

  const configJson = JSON.stringify({
    contentSize: contentSize ?? null,
    editable: editable ?? true,
    touchMode: touchMode ?? 'drawing',
    pointerTouchMode: pointerTouchMode ?? 'selection',
    touchAutomaticallyDraws: touchAutomaticallyDraws ?? null,
    rulerActive: rulerActive ?? null,
    zoomRange: zoomRange ?? null,
    featureSet: featureSet ?? 'latest',
    toolPickerVisible: toolPickerVisible ?? true,
    toolItems: toolItems ?? null,
    autoFocus: autoFocus ?? true,
    insertButton: insertButton ?? true,
    insertMenuActions: insertMenuActions ?? [],
    scroll: scroll ?? null,
    adornments: adornments ?? null,
    changeThrottleMs: changeThrottleMs ?? 32,
    emitsVisibleFrame: onViewportChange != null,
  })

  // Setup is one ordered chain: configuration, background, initial document,
  // then the calls that waited for the view.
  const setupRef = useRef(createPaperKitQueue())
  useEffect(() => {
    if (canvas == null || canvas !== activeRef.current) return
    setupRef.current(() => canvas.configure(configJson)).catch(reportError)
  }, [canvas, configJson, reportError])

  const backgroundData =
    background != null && 'data' in background ? background.data : undefined
  const backgroundUri =
    background != null && 'uri' in background ? background.uri : undefined
  const backgroundOptions = JSON.stringify({
    page: background?.page,
    frame: background?.frame,
  })
  const hadBackgroundRef = useRef(false)
  useEffect(() => {
    if (canvas == null || canvas !== activeRef.current) return
    const source =
      backgroundData ??
      (backgroundUri != null ? { uri: backgroundUri } : undefined)
    if (source == null && !hadBackgroundRef.current) return
    hadBackgroundRef.current = source != null
    setupRef
      .current(async () =>
        canvas.setBackground(
          backgroundOptions,
          source == null ? undefined : await readPaperKitSource(source)
        )
      )
      .catch(reportError)
  }, [canvas, backgroundData, backgroundUri, backgroundOptions, reportError])

  const initialDataRef = useRef(initialData)
  useEffect(() => {
    if (canvas == null || canvas !== activeRef.current) return
    const ready = readyRef.current
    const layout = layoutRef.current
    setupRef
      .current(async () => {
        if (initialDataRef.current != null) {
          await canvas.setData(initialDataRef.current)
          return
        }
        // Without another size, an empty document gets the view's.
        const { contentSize: size, background: page } = propsRef.current
        if (size == null && page == null) await layout.promise
      })
      .catch(reportError)
      .then(() => {
        ready.resolve(canvas)
        if (ready === readyRef.current) propsRef.current.onReady?.()
      })
  }, [canvas, reportError])

  useImperativeHandle(ref, () => {
    let current: PaperKitCanvas | undefined
    const run = <T,>(task: () => Promise<T>): Promise<T> => {
      const ready = readyRef.current.promise
      return queueRef.current(async () => {
        current = await ready
        return task()
      })
    }
    const native = (): PaperKitCanvas => {
      if (current == null) throw new Error('PaperKitView is not ready')
      return current
    }
    const json = <T,>(task: () => Promise<string>): Promise<T> =>
      run(async () => JSON.parse(await task()) as T)

    return {
      ...createMarkupMethods(native, run),
      undo: () => run(() => native().undo()),
      redo: () => run(() => native().redo()),
      getHistory: () => json(() => native().getHistory()),
      getSelectedMarkup: () =>
        run(async () => (await native().getSelectedMarkup()) ?? null),
      getSelection: async () =>
        (await json<{ ids: string[] }>(() => native().getSelection())).ids,
      setSelection: (ids) =>
        run(() => native().setSelection(JSON.stringify({ ids }))),
      setTool: (tool) => run(() => native().setTool(JSON.stringify(tool))),
      getTool: () => json(() => native().getTool()),
      setToolPickerVisible: (visible) =>
        run(() => native().setToolPickerVisible(visible)),
      showInsertMenu: (options) =>
        run(() => native().showInsertMenu(JSON.stringify(options ?? {}))),
      dismissInsertMenu: () => run(() => native().dismissInsertMenu()),
      getViewport: () => json(() => native().getViewport()),
      setViewport: (viewport) =>
        run(() => native().setViewport(JSON.stringify(viewport))),
      getSuggestedFrame: (frame) =>
        json(() => native().getSuggestedFrame(JSON.stringify({ frame }))),
      getAdornmentFrame: (id) =>
        run(async () => {
          const frame = await native().getAdornmentFrame(id)
          return frame == null ? null : (JSON.parse(frame) as PencilKitRect)
        }),
    }
  }, [])

  if (canvas == null || NativePaperKitView == null) return null
  return <NativePaperKitView {...viewProps} canvasId={canvas.canvasId} />
})
Canvas.displayName = 'PaperKitCanvas'

/**
 * Apple's PaperKit canvas (`PaperMarkupViewController`): ink, shapes, lines,
 * text boxes and images in one document, optionally over an image or PDF page.
 * iOS 26+; renders `fallback` elsewhere.
 */
export const PaperKitView = forwardRef<PaperKitViewRef, PaperKitViewProps>(
  (props, ref) => {
    const [supported] = useState(PaperKitUtils.isSupported)
    if (!supported) return <>{props.fallback ?? null}</>
    return <Canvas {...props} ref={ref} />
  }
)
PaperKitView.displayName = 'PaperKitView'
