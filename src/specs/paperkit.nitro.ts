import { type HybridObject } from 'react-native-nitro-modules'

/**
 * A headless PaperKit document (`PaperMarkup`): load, edit, inspect and render
 * markup without a view. iOS 26+. Use it through `createPaperKitDocument()`,
 * which adds types to the JSON payloads.
 */
export interface PaperKitDocument extends HybridObject<{ ios: 'swift' }> {
  /** Replaces the markup with `PaperMarkup.dataRepresentation()` bytes. */
  setData(data: ArrayBuffer): Promise<void>
  getData(): Promise<ArrayBuffer>
  /** Resolves a `PaperKitMarkupInfo`. */
  getInfo(): Promise<string>
  /** Text for a search index (`PaperMarkup.indexableContent`), or undefined. */
  getIndexableContent(): Promise<string | undefined>
  /**
   * `editJson` is one `PaperKitEdit`; `data` carries its binary part (image,
   * drawing or markup bytes). Resolves `{"ids": string[]}`, the ids of the
   * inserted elements (empty before iOS 27).
   */
  edit(editJson: string, data?: ArrayBuffer): Promise<string>
  /** iOS 27+. Resolves `{"elements": PaperKitElement[]}`. */
  getElements(optionsJson: string): Promise<string>
  /** iOS 27+. PNG bytes of an image element. */
  getElementImage(elementId: string): Promise<ArrayBuffer>
  /** `optionsJson` is a `PaperKitRenderOptions`. */
  render(optionsJson: string): Promise<ArrayBuffer>
  /** Like `render`, written to a temporary file. Resolves a `PaperKitRenderedFile`. */
  renderToFile(optionsJson: string): Promise<string>
}

/**
 * The native side of one `PaperKitView`: owns the `PaperMarkupViewController`.
 * iOS 26+. Use it through the `PaperKitView` ref.
 */
export interface PaperKitCanvas extends HybridObject<{ ios: 'swift' }> {
  /** Links the native view (`canvasId` prop) to this object. */
  readonly canvasId: number
  /** `configJson` is the view's whole configuration; only changes are applied. */
  configure(configJson: string): Promise<void>
  /** Image or PDF bytes to mark up; undefined clears the background. */
  setBackground(optionsJson: string, data?: ArrayBuffer): Promise<void>
  /** Receives every event as (type, JSON payload), on the JS thread. */
  setEventListener(listener: (type: string, payloadJson: string) => void): void
  /** Detaches the view controller, tool picker and listener. */
  teardown(): void

  setData(data: ArrayBuffer): Promise<void>
  getData(): Promise<ArrayBuffer>
  getInfo(): Promise<string>
  getIndexableContent(): Promise<string | undefined>
  edit(editJson: string, data?: ArrayBuffer): Promise<string>
  getElements(optionsJson: string): Promise<string>
  getElementImage(elementId: string): Promise<ArrayBuffer>
  render(optionsJson: string): Promise<ArrayBuffer>
  renderToFile(optionsJson: string): Promise<string>

  undo(): Promise<boolean>
  redo(): Promise<boolean>
  /** Resolves `{"canUndo": boolean, "canRedo": boolean}`. */
  getHistory(): Promise<string>

  /** The selected content as markup bytes; undefined when nothing is selected. */
  getSelectedMarkup(): Promise<ArrayBuffer | undefined>
  /** iOS 27+. Resolves `{"ids": string[]}`. */
  getSelection(): Promise<string>
  /** iOS 27+. `selectionJson` is `{"ids": string[]}`. */
  setSelection(selectionJson: string): Promise<void>

  setTool(toolJson: string): Promise<void>
  getTool(): Promise<string>
  setToolPickerVisible(visible: boolean): Promise<void>
  /** Presents `MarkupEditViewController`. `optionsJson`: `{"sourceRect"?: PencilKitRect}`. */
  showInsertMenu(optionsJson: string): Promise<void>
  dismissInsertMenu(): Promise<void>

  /** Resolves a `PaperKitViewport`. */
  getViewport(): Promise<string>
  /** `viewportJson`: `{"visibleFrame"?: PencilKitRect, "zoomScale"?: number, "animated"?: boolean}`. */
  setViewport(viewportJson: string): Promise<void>
  /** Where PaperKit would place new content of `frameJson`'s size. */
  getSuggestedFrame(frameJson: string): Promise<string>
  /** iOS 27+. The adornment's frame in view coordinates, or undefined. */
  getAdornmentFrame(adornmentId: string): Promise<string | undefined>
}
