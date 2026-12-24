import { Platform } from 'react-native'
import { NitroModules } from 'react-native-nitro-modules'
import { MunimPencilkit, PencilKitUnsupportedError } from './native'
import type {
  PaperKitCapabilities,
  PaperKitElement,
  PaperKitMarkupInfo,
  PaperKitMarkupMethods,
  PaperKitRenderedFile,
  PaperKitSource,
} from './paperkitTypes'
import type {
  PaperKitCanvas,
  PaperKitDocument as PaperKitDocumentSpec,
} from './specs/paperkit.nitro'
import type { PencilKitCapabilities, PencilKitRect } from './types'

/** Reads `file:`, `data:` and `http(s):` URIs. */
const readUri = (uri: string): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const fail = () => reject(new Error(`Could not read ${uri.slice(0, 200)}`))
    // Not fetch(): React Native's Response.arrayBuffer() needs a FileReader
    // method that older versions do not implement.
    const request = new XMLHttpRequest()
    request.open('GET', uri)
    request.responseType = 'arraybuffer'
    request.onerror = fail
    request.ontimeout = fail
    request.onload = () => {
      const data = request.response as ArrayBuffer | null
      // file: and data: requests report status 0 or 200.
      const ok =
        request.status === 0 || (request.status >= 200 && request.status < 300)
      if (ok && data != null && data.byteLength > 0) resolve(data)
      else fail()
    }
    request.send()
  })

export const readPaperKitSource = async (
  source: PaperKitSource
): Promise<ArrayBuffer> =>
  source instanceof ArrayBuffer ? source : readUri(source.uri)

/** Runs calls one after another, in the order they were made. */
export type PaperKitQueue = <T>(task: () => Promise<T>) => Promise<T>

export const createPaperKitQueue = (): PaperKitQueue => {
  let tail: Promise<unknown> = Promise.resolve()
  return (task) => {
    const result = tail.then(task, task)
    tail = result.catch(() => undefined)
    return result
  }
}

type MarkupNative = Pick<
  PaperKitCanvas,
  | 'setData'
  | 'getData'
  | 'getInfo'
  | 'getIndexableContent'
  | 'edit'
  | 'getElements'
  | 'getElementImage'
  | 'render'
  | 'renderToFile'
>

/** The typed calls over either native object. */
export const createMarkupMethods = (
  native: () => MarkupNative,
  run: PaperKitQueue
): PaperKitMarkupMethods => {
  const edit = (
    type: string,
    options: object = {},
    source?: PaperKitSource
  ): Promise<string[]> =>
    run(async () => {
      const data = source == null ? undefined : await readPaperKitSource(source)
      const json = JSON.stringify({ ...options, type })
      const result = await native().edit(json, data)
      return (JSON.parse(result) as { ids: string[] }).ids
    })
  const change = async (
    type: string,
    options?: object,
    source?: PaperKitSource
  ): Promise<void> => {
    await edit(type, options, source)
  }

  return {
    getData: () => run(() => native().getData()),
    setData: (data) => run(() => native().setData(data)),
    getInfo: () =>
      run(
        async () => JSON.parse(await native().getInfo()) as PaperKitMarkupInfo
      ),
    getIndexableContent: () =>
      run(async () => (await native().getIndexableContent()) ?? null),

    insertShape: (options) => edit('insertShape', options),
    insertLine: (options) => edit('insertLine', options),
    insertTextBox: (options) => edit('insertTextBox', options),
    insertImage: (image, options) => edit('insertImage', options, image),
    insertLink: (options) => edit('insertLink', options),
    insertLoupe: (options) => edit('insertLoupe', options),
    appendStrokes: (strokes) => edit('appendStrokes', { strokes }),
    appendDrawing: (archive) => edit('appendDrawing', {}, archive),
    appendMarkup: (data) => edit('appendMarkup', {}, data),

    transformContent: (transform) => change('transform', { transform }),
    setBounds: (bounds) => change('setBounds', { bounds }),
    setBackgroundColor: (color) => change('setBackgroundColor', { color }),
    removeUnsupportedContent: (featureSet) =>
      change('removeUnsupported', { featureSet }),

    getElements: (options) =>
      run(async () => {
        const json = await native().getElements(JSON.stringify(options ?? {}))
        return (JSON.parse(json) as { elements: PaperKitElement[] }).elements
      }),
    getElementImage: (id) => run(() => native().getElementImage(id)),
    updateElement: (id, changes) => change('updateElement', { id, changes }),
    replaceElementImage: (id, image) =>
      change('updateElement', { id, changes: {} }, image),
    removeElements: (ids) => change('removeElements', { ids }),
    reorderElements: (ids) => change('reorderElements', { ids }),

    render: (options) =>
      run(() => native().render(JSON.stringify(options ?? {}))),
    renderToFile: (options) =>
      run(
        async () =>
          JSON.parse(
            await native().renderToFile(JSON.stringify(options ?? {}))
          ) as PaperKitRenderedFile
      ),
  }
}

/** A PaperKit document without a view. See `createPaperKitDocument`. */
export type PaperKitDocument = PaperKitMarkupMethods

/**
 * Creates a PaperKit document to load, edit, inspect and render without
 * showing it. Pass `data` (from `getData()`) to load one, or `bounds` for the
 * page of an empty one (default 768 x 1024). iOS 26+: on older iOS the calls
 * reject; on Android this throws `PencilKitUnsupportedError`.
 */
export const createPaperKitDocument = (
  options: { data?: ArrayBuffer; bounds?: PencilKitRect } = {}
): PaperKitDocument => {
  if (Platform.OS !== 'ios') {
    throw new PencilKitUnsupportedError('createPaperKitDocument')
  }
  const native =
    NitroModules.createHybridObject<PaperKitDocumentSpec>('PaperKitDocument')
  const queue = createPaperKitQueue()
  let setup: Promise<void> | undefined
  // A failed load makes every later call reject with its reason, rather than
  // silently working on an empty document. setData() recovers.
  const run: PaperKitQueue = (task) =>
    queue(async () => {
      await setup
      return task()
    })
  const document = createMarkupMethods(() => native, run)
  if (options.data != null) {
    setup = native.setData(options.data)
  } else if (options.bounds != null) {
    const { bounds } = options
    setup = native
      .edit(JSON.stringify({ type: 'setBounds', bounds }), undefined)
      .then(() => undefined)
  }
  setup?.catch(() => undefined)
  return {
    ...document,
    setData: (data) =>
      queue(async () => {
        await native.setData(data)
        setup = undefined
      }),
  }
}

const capabilities = (): PaperKitCapabilities =>
  (
    JSON.parse(
      MunimPencilkit.getPencilKitCapabilities()
    ) as PencilKitCapabilities
  ).paperKit ?? {
    supported: false,
    minimumIOSVersion: '26.0',
    elements: false,
    adornments: false,
    selectionIds: false,
    scrollConfiguration: false,
  }

export const PaperKitUtils = {
  /** iOS 26+ (app built with Xcode 26 or later). */
  isSupported: (): boolean => capabilities().supported,
  /** The same object as `PencilKitUtils.getCapabilities().paperKit`. */
  getCapabilities: capabilities,
}
