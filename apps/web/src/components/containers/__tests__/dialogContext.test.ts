import { afterEach, describe, expect, test } from 'bun:test'
import { overlayRootOf } from '../dialogContext'

afterEach(() => {
  document.body.innerHTML = ''
})

/** The anchor in `markup`, and the <dialog> around it, answering `:modal` as told. */
function anchorIn(markup: string, modal: boolean | 'unknown' = false): Element {
  document.body.innerHTML = markup
  const anchor = document.querySelector('#anchor')
  if (anchor === null) throw new Error('no anchor')
  const dialog = anchor.closest('dialog')
  if (dialog !== null) {
    const matches = dialog.matches.bind(dialog)
    Object.defineProperty(dialog, 'matches', {
      value: (selector: string): boolean => {
        if (selector !== ':modal') return matches(selector)
        if (modal === 'unknown') throw new SyntaxError(`'${selector}' is not a valid selector`)
        return modal
      },
    })
  }
  return anchor
}

describe('overlayRootOf: where an overlay anchored to a node portals', () => {
  test('outside any dialog: the body (undefined)', () => {
    expect(overlayRootOf(anchorIn('<p><span id="anchor"></span></p>'))).toBeUndefined()
  })

  test('inside a shut dialog: the body', () => {
    expect(
      overlayRootOf(anchorIn('<dialog><span id="anchor"></span></dialog>', true))
    ).toBeUndefined()
  })

  test('inside an open modal dialog: that dialog', () => {
    const anchor = anchorIn('<dialog open><span id="anchor"></span></dialog>', true)
    expect(overlayRootOf(anchor)).toBe(anchor.closest('dialog') as HTMLElement)
  })

  test('inside an open dialog that is not modal: the body', () => {
    expect(
      overlayRootOf(anchorIn('<dialog open><span id="anchor"></span></dialog>'))
    ).toBeUndefined()
  })

  describe('in an engine with no :modal', () => {
    test('a kit-driven dialog is modal', () => {
      const anchor = anchorIn(
        '<st-dialog><dialog open><span id="anchor"></span></dialog></st-dialog>',
        'unknown'
      )
      expect(overlayRootOf(anchor)).toBe(anchor.closest('dialog') as HTMLElement)
    })

    test('unless it is contained', () => {
      const anchor = anchorIn(
        '<st-dialog contained><dialog open><span id="anchor"></span></dialog></st-dialog>',
        'unknown'
      )
      expect(overlayRootOf(anchor)).toBeUndefined()
    })
  })
})
