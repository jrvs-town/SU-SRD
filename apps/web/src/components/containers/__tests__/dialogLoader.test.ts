import { describe, expect, mock, test } from 'bun:test'
import { dialogDefined, dialogLoader } from '../dialogLoader'

describe('dialogLoader: the kit dialog, loaded once for every shell', () => {
  test('loads once, however many shells ask', async () => {
    const importDialog = mock(() => Promise.resolve({ StDialog: class {} }))
    const loader = dialogLoader(importDialog)
    expect(loader.asked()).toBe(false)
    const [first, second] = await Promise.all([loader.load(), loader.load()])
    expect([first, second]).toEqual([true, true])
    expect(loader.asked()).toBe(true)
    expect(importDialog).toHaveBeenCalledTimes(1)
  })

  test('a module with no dialog in it is not a dialog', async () => {
    expect(await dialogLoader(() => Promise.resolve({})).load()).toBe(false)
  })

  test('a failed load is let go, so the next ask tries again', async () => {
    const importDialog = mock()
      .mockImplementationOnce(() => Promise.reject(new Error('chunk gone')))
      .mockImplementationOnce(() => Promise.resolve({ StDialog: class {} }))
    const loader = dialogLoader(importDialog)
    expect(await loader.load()).toBe(false)
    expect(loader.asked()).toBe(false)
    expect(await loader.load()).toBe(true)
    expect(importDialog).toHaveBeenCalledTimes(2)
  })

  test('the test DOM has the kit dialog defined (test/happydom.ts preloads it)', () => {
    expect(dialogDefined()).toBe(true)
  })
})
