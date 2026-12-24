import { Platform } from 'react-native'
import { NitroModules } from 'react-native-nitro-modules'
import { createPaperKitQueue } from '../src/paperkit'

type PaperKitModule = typeof import('../src/paperkit')

const load = (os: string): PaperKitModule => {
  let loaded: PaperKitModule | undefined
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { ...Platform, OS: os } }))
    jest.doMock('react-native-nitro-modules', () => ({ NitroModules }))
    loaded = jest.requireActual('../src/paperkit')
  })
  return loaded!
}

const bytes = (...values: number[]) => new Uint8Array(values).buffer

const fakeDocument = () => ({
  setData: jest.fn(async (_data: ArrayBuffer) => undefined),
  getData: jest.fn(async () => bytes(1, 2)),
  getInfo: jest.fn(async () => '{"elementCount":0}'),
  getIndexableContent: jest.fn(async () => undefined),
  edit: jest.fn(
    async (_json: string, _data?: ArrayBuffer) => '{"ids":["element"]}'
  ),
  getElements: jest.fn(async (_json: string) => '{"elements":[]}'),
  getElementImage: jest.fn(async () => bytes(3)),
  render: jest.fn(async (_json: string) => bytes(4)),
  renderToFile: jest.fn(async () => '{"fileUrl":"file:///x.png"}'),
})

describe('PaperKit on Android', () => {
  it('reports PaperKit as unsupported', () => {
    const { PaperKitUtils } = load('android')
    expect(PaperKitUtils.isSupported()).toBe(false)
    expect(PaperKitUtils.getCapabilities()).toMatchObject({
      supported: false,
      elements: false,
    })
  })

  it('throws the package error when creating a document', () => {
    const { createPaperKitDocument } = load('android')
    expect(() => createPaperKitDocument()).toThrow(
      expect.objectContaining({ code: 'ERR_PENCILKIT_UNSUPPORTED_PLATFORM' })
    )
  })
})

describe('createPaperKitDocument', () => {
  let native: ReturnType<typeof fakeDocument>
  let createHybridObject: jest.SpyInstance

  beforeEach(() => {
    native = fakeDocument()
    createHybridObject = jest
      .spyOn(NitroModules, 'createHybridObject')
      .mockImplementation(((name: string) =>
        name === 'PaperKitDocument' ? native : {}) as never)
  })

  afterEach(() => createHybridObject.mockRestore())

  it('sends edits as JSON and resolves the new ids', async () => {
    const document = load('ios').createPaperKitDocument()
    await expect(
      document.insertShape({ shape: 'star', fillColor: null })
    ).resolves.toEqual(['element'])
    expect(native.edit).toHaveBeenCalledWith(
      '{"shape":"star","fillColor":null,"type":"insertShape"}',
      undefined
    )
  })

  it('passes image bytes next to the JSON', async () => {
    const document = load('ios').createPaperKitDocument()
    const image = bytes(9)
    await document.insertImage(image, { opacity: 0.5 })
    expect(native.edit).toHaveBeenCalledWith(
      '{"opacity":0.5,"type":"insertImage"}',
      image
    )
  })

  it('sets the bounds before the first call', async () => {
    const bounds = { x: 0, y: 0, width: 10, height: 20 }
    const document = load('ios').createPaperKitDocument({ bounds })
    await document.getInfo()
    expect(JSON.parse(native.edit.mock.calls[0]![0])).toEqual({
      type: 'setBounds',
      bounds,
    })
    expect(native.edit.mock.invocationCallOrder[0]).toBeLessThan(
      native.getInfo.mock.invocationCallOrder[0]!
    )
  })

  it('rejects every call after a failed load until setData succeeds', async () => {
    native.setData.mockRejectedValueOnce(new Error('bad data'))
    const document = load('ios').createPaperKitDocument({ data: bytes(0) })
    await expect(document.getInfo()).rejects.toThrow('bad data')
    await expect(document.getData()).rejects.toThrow('bad data')
    await document.setData(bytes(1))
    await expect(document.getInfo()).resolves.toEqual({ elementCount: 0 })
  })

  it('maps missing indexable content to null', async () => {
    const document = load('ios').createPaperKitDocument()
    await expect(document.getIndexableContent()).resolves.toBeNull()
  })
})

describe('createPaperKitQueue', () => {
  it('runs calls in order and continues after a failure', async () => {
    const queue = createPaperKitQueue()
    const order: number[] = []
    const slow = queue(async () => {
      await new Promise<void>((resolve) => setTimeout(() => resolve(), 5))
      order.push(1)
    })
    const failing = queue(async () => {
      order.push(2)
      throw new Error('no')
    })
    const last = queue(async () => {
      order.push(3)
      return 'done'
    })
    await slow
    await expect(failing).rejects.toThrow('no')
    await expect(last).resolves.toBe('done')
    expect(order).toEqual([1, 2, 3])
  })
})
