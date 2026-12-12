/**
 * Tabs before the kit's tab elements arrive: the stand-in a lazily loaded row
 * leans on (a press, Enter and the arrows still choose, and the row is a
 * tablist with one tab in the tab order).
 */
import { afterEach, describe, expect, it, mock, spyOn } from 'bun:test'
import { act, render, within } from '@testing-library/react'
import { Tab, TabList, Tabs } from '../Tabs'

// The kit's tabs never arrive here (offline, or a chunk gone after a deploy),
// so the row stays on its stand-in for the whole file.
mock.module('srdtown/ui/tab', () => ({
  get StTab(): never {
    throw new Error('offline')
  },
}))

/** A press, as the browser sends it (`fireEvent` needs the window this document lacks). */
function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })
}
function key(el: Element, name: string) {
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
  })
}

const VALUES = ['act', 'crew', 'feed'] as const
type Value = (typeof VALUES)[number]

/** Renders a row whose kit is not defined yet (as on a first mount in a browser). */
async function renderEarly(open: string, seen: Value[]) {
  // A document of its own, with no window, where no custom element upgrades.
  const page = document.implementation.createHTMLDocument()
  const get = spyOn(customElements, 'get').mockReturnValue(undefined)
  const reported = spyOn(globalThis, 'reportError').mockImplementation(() => undefined)
  const { container } = render(
    <Tabs value={open as Value} onValueChange={(next: Value) => seen.push(next)}>
      <TabList label="Play">
        {VALUES.map((v) => (
          <Tab key={v} value={v}>
            {v}
          </Tab>
        ))}
      </TabList>
    </Tabs>,
    { container: page.body.appendChild(page.createElement('div')), baseElement: page.body }
  )
  // The failed load settles (and is reported) with the row still on its stand-in.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
  return { get, reported, page, view: within(container) }
}

describe('Tabs before the kit loads', () => {
  let spies: Awaited<ReturnType<typeof renderEarly>> | undefined
  const tab = (name: Value) => spies?.view.getByText(name).closest('st-tab') as HTMLElement
  afterEach(() => {
    spies?.get.mockRestore()
    spies?.reported.mockRestore()
  })

  it('is a labelled tablist whose open tab is the one in the tab order', async () => {
    spies = await renderEarly('crew', [])
    // Read off the row: role queries need a window, which this document has none of.
    const row = tab('act').closest('st-tab-list')
    expect([row?.getAttribute('role'), row?.getAttribute('aria-label')]).toEqual([
      'tablist',
      'Play',
    ])
    expect(tab('act').getAttribute('role')).toBe('tab')
    expect(VALUES.map((v) => tab(v).tabIndex)).toEqual([-1, 0, -1])
    expect(spies.reported).toHaveBeenCalledTimes(1)
  })

  it('puts the first tab in the tab order when no tab is open', async () => {
    spies = await renderEarly('units', [])
    expect(VALUES.map((v) => tab(v).tabIndex)).toEqual([0, -1, -1])
  })

  it('chooses the tab pressed, or the one Enter, the arrows, Home or End land on', async () => {
    const seen: Value[] = []
    spies = await renderEarly('act', seen)
    click(spies.view.getByText('feed'))
    key(tab('act'), 'ArrowRight')
    key(tab('act'), 'ArrowLeft')
    key(tab('crew'), 'Home')
    key(tab('act'), 'End')
    key(tab('crew'), 'Enter')
    // The open tab, chosen again, asks nothing; other keys do nothing.
    click(tab('act'))
    key(tab('act'), 'Home')
    key(tab('crew'), 'a')
    expect(seen).toEqual(['feed', 'crew', 'feed', 'feed', 'crew'])
  })
})
