import type { CSSProperties, ReactNode } from 'react'
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { StTabs, StTabsChangeEvent } from 'srdtown/ui/tabs'
import { borderWidth, radius, space } from '../../design/tokens'
import { cn } from '../../lib/cn'
import { capsLabel } from './capsLabel'

/**
 * Tabs — a row of tabs that switches what one region shows, over
 * srdtown/ui's `st-tabs` (chrome K10): the only `role="tablist"` in the app. A
 * row that sets a value is a `Segmented`; one on/off is a `Toggle`. A tab's
 * label is never cut to "…" (C5): it wraps or the tab widens.
 *
 * It brings the WAI-ARIA tabs keyboard model with it, which is why it exists
 * rather than a row of buttons wearing `role="tab"`: ArrowLeft/ArrowRight move
 * between tabs (wrapping), Home/End jump to the ends, Tab moves into the open
 * panel, and each tab is tied to its panel by `aria-controls` /
 * `aria-labelledby`. Moving with the arrows also selects, the behaviour a
 * reader of a small, cheap-to-switch panel expects. The tabs are written in
 * the page (`st-tab`), not drawn in the kit's shadow root, so a screen reader
 * can follow those ids. Their script loads when the first `Tabs` mounts.
 *
 * Controlled only: the caller owns which tab is open, so it decides whether
 * that is component state, a URL or anything else. Compose it as
 * `Tabs` › `TabList` › `Tab`…, then one `TabPanel` per tab, in the tabs'
 * order. A panel's content renders only while its tab is open. Tabs with no
 * `TabPanel` (Play's panes, which are columns again on a wide screen) each
 * name the region they show with `controls`.
 *
 * Styling follows the per-property split (ADR-046): static geometry and type as style
 * objects, every colour (each of which changes on hover, focus or selection)
 * in `.su-tab` in `styles/partials/controls.css`.
 */

/** The keys that move along the row (Enter and Space choose the tab they are on). */
const MOVES = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End'])

/** The open tab's value. */
const OpenTab = createContext<{ value: string | undefined }>({ value: undefined })

type TabsProps<Value extends string> = {
  value: Value
  onValueChange: (value: Value) => void
  children: ReactNode
  style?: CSSProperties
}

/**
 * The kit's tab elements, loaded the first time a `Tabs` mounts, so a route
 * that draws none never fetches them (the bundle budgets). A browser upgrades
 * the elements already on the page as each arrives, so the order matters: the
 * tabs and panels first, which the row and the root read as they upgrade (the
 * kit's bundle would otherwise define the root before its tabs). Each module's
 * class is what is waited for, so its definition is what the import is for. A
 * failed load is forgotten, so the next try fetches again.
 */
let loading: Promise<unknown> | undefined
const loadTabs = (): Promise<unknown> =>
  (loading ??= Promise.all([import('srdtown/ui/tab'), import('srdtown/ui/tab-panel')])
    .then(([{ StTab }, { StTabPanel }]) =>
      import('srdtown/ui/tab-list').then(({ StTabList }) =>
        import('srdtown/ui/tabs').then(({ StTabs }) => [StTab, StTabPanel, StTabList, StTabs])
      )
    )
    .catch((error: unknown) => {
      loading = undefined
      throw error
    }))

/** How long a `Tabs` whose kit failed to load waits before it tries again. */
const RETRY_MS = 5000
/** How many times it tries in all. */
const RETRIES = 4
const defined = (): boolean =>
  typeof customElements !== 'undefined' && customElements.get('st-tabs') !== undefined

export function Tabs<Value extends string>({
  value,
  onValueChange,
  children,
  style,
}: TabsProps<Value>) {
  const ref = useRef<StTabs>(null)
  const latest = useRef({ value, onValueChange })
  latest.current = { value, onValueChange }
  const [ready, setReady] = useState(defined)

  useEffect(() => {
    if (ready) return
    let live = true
    let retry: ReturnType<typeof setTimeout> | undefined
    let tries = 0
    const load = () => {
      loadTabs().then(
        () => live && setReady(true),
        (error: unknown) => {
          // Reported once, and tried a few more times: until then the tabs
          // still work, from the stand-in below.
          if (tries === 0) globalThis.reportError?.(error)
          tries += 1
          if (live && tries < RETRIES) retry = setTimeout(load, RETRY_MS * tries)
        }
      )
    }
    load()
    return () => {
      live = false
      clearTimeout(retry)
    }
  }, [ready])

  // Until the kit's tabs arrive (or if they never do), a stand-in: the open
  // tab, or else the first, is the row's stop for the Tab key, and a press,
  // Enter, Space, the arrows, Home and End choose as the kit's would.
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || ready) return
    const own = () =>
      [...root.querySelectorAll<HTMLElement>('st-tab')].filter(
        (tab) => tab.closest('st-tabs') === root
      )
    // The row is a tablist until the kit draws its own (in the row's shadow root).
    const rows = [...root.querySelectorAll<HTMLElement>('st-tab-list')].filter(
      (row) => row.closest('st-tabs') === root
    )
    for (const row of rows) {
      row.setAttribute('role', 'tablist')
      row.setAttribute('aria-label', row.dataset.label ?? '')
    }
    const written = own()
    const open = written.findIndex((tab) => tab.dataset.value === value)
    for (const [index, tab] of written.entries())
      tab.tabIndex = index === (open >= 0 ? open : 0) ? 0 : -1
    const choose = (tab: HTMLElement) => {
      const next = tab.dataset.value
      // Only tabs this root was given are drawn, and each was given a `Value`.
      if (next !== undefined && next !== latest.current.value)
        latest.current.onValueChange(next as Value)
    }
    const pressed = (event: Event) => {
      const tab = (event.target as Element).closest<HTMLElement>('st-tab')
      return tab && tab.closest('st-tabs') === root ? tab : null
    }
    const onClick = (event: MouseEvent) => {
      const tab = pressed(event)
      if (tab) choose(tab)
    }
    const onKey = (event: KeyboardEvent) => {
      const tab = pressed(event)
      if (!tab) return
      const row = own()
      const at = row.indexOf(tab)
      const to =
        event.key === 'ArrowRight'
          ? row[(at + 1) % row.length]
          : event.key === 'ArrowLeft'
            ? row[(at - 1 + row.length) % row.length]
            : event.key === 'Home'
              ? row[0]
              : event.key === 'End'
                ? row.at(-1)
                : event.key === 'Enter' || event.key === ' '
                  ? tab
                  : undefined
      if (!to) return
      event.preventDefault()
      to.focus()
      choose(to)
    }
    root.addEventListener('click', onClick)
    root.addEventListener('keydown', onKey)
    return () => {
      root.removeEventListener('click', onClick)
      root.removeEventListener('keydown', onKey)
      for (const row of rows) {
        row.removeAttribute('role')
        row.removeAttribute('aria-label')
      }
    }
  })

  // Before the first paint: the kit's tabs answer a press as soon as they connect.
  useLayoutEffect(() => {
    const tabs = ref.current
    if (!tabs || !ready) return
    /** The tab of `value`, or -1 when it has none (Play's Units, opened from the bar). */
    const indexOf = (value: string) => tabs.tabs.findIndex((tab) => tab.dataset.value === value)
    /** The tab of this row a key was pressed on, not one in a nested row or a field. */
    const ownTab = (event: Event): HTMLElement | undefined => {
      const from = event.target as HTMLElement
      return from.localName === 'st-tab' && from.closest('st-tabs') === tabs ? from : undefined
    }
    const onChange = (event: Event) => {
      if (event.target !== tabs) return
      const { index } = (event as StTabsChangeEvent).detail
      // Every tab this root holds was given a `Value`, so the one it reports is one.
      const next = tabs.tabs[index]?.dataset.value as Value | undefined
      // Nothing moves until the caller says so: back to its value, then ask.
      tabs.selected = indexOf(latest.current.value)
      if (next !== undefined) latest.current.onValueChange(next)
    }
    // The arrows move from the tab they are pressed on, whatever is selected
    // (none, or one whose caller has not caught up yet)...
    const onKey = (event: KeyboardEvent) => {
      const from = ownTab(event)
      if (!MOVES.has(event.key) || !from) return
      const index = indexOf(from.dataset.value ?? '')
      if (index >= 0) tabs.selected = index
    }
    // ...and once the kit has moved, the selection is the caller's again
    // (Home on the first tab moves nowhere, and asks nothing).
    const afterKey = (event: KeyboardEvent) => {
      if (MOVES.has(event.key) && ownTab(event)) tabs.selected = indexOf(latest.current.value)
    }
    tabs.addEventListener('st-change', onChange)
    tabs.addEventListener('keydown', onKey, true)
    tabs.addEventListener('keydown', afterKey)
    return () => {
      tabs.removeEventListener('st-change', onChange)
      tabs.removeEventListener('keydown', onKey, true)
      tabs.removeEventListener('keydown', afterKey)
    }
  }, [ready])

  // The open tab is the caller's: the kit's index follows it on every render,
  // read from the tabs in the page now, then again once the kit has collected
  // a row this render changed (its observer runs after this commit). No tab for
  // the open value selects none, so any tab pressed next is a change.
  useLayoutEffect(() => {
    const tabs = ref.current
    if (!tabs || !ready) return
    const follow = () => {
      const written = [...tabs.querySelectorAll<HTMLElement>('st-tab')].filter(
        (tab) => tab.closest('st-tabs') === tabs
      )
      tabs.selected = written.findIndex((tab) => tab.dataset.value === value)
    }
    follow()
    queueMicrotask(follow)
  })

  return createElement(
    'st-tabs',
    { ref, style },
    <OpenTab.Provider value={{ value }}>{children}</OpenTab.Provider>
  )
}

const LIST = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: space[4],
} satisfies CSSProperties

export function TabList({
  label,
  children,
  style,
}: {
  /** The accessible name of the tab row ("Display", "Filter by timing"). */
  label: string
  children: ReactNode
  style?: CSSProperties
}) {
  return createElement(
    'st-tab-list',
    {
      className: 'su-tab-list',
      label,
      // For `Tabs`' stand-in, which names the row until the kit does.
      'data-label': label,
      style: { ...LIST, ...style },
    },
    children
  )
}

const TAB = {
  padding: `${space[6]} ${space[8]}`,
  borderRadius: radius.card,
  borderStyle: 'solid',
  borderWidth: borderWidth.chrome,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
} satisfies CSSProperties
const TAB_CLASS = cn('su-tab', 'su-focus-ring', capsLabel({ size: 'note' }))

export function Tab({
  value,
  children,
  style,
  id,
  controls,
}: {
  value: string
  children: ReactNode
  /**
   * Geometry over the default (Play's narrow tabs fill a quarter of
   * the row each). Never a colour: those change on hover and selection, so
   * they stay in `.su-tab`.
   */
  style?: CSSProperties
  /**
   * For a panel the caller draws itself rather than as a `TabPanel` (Play's
   * panes, which are columns again on a wide screen): the tab's id, which the
   * panel names as its `aria-labelledby`, and the panel's id it controls.
   */
  id?: string
  controls?: string
}) {
  const open = useContext(OpenTab).value === value
  return createElement(
    'st-tab',
    {
      // The kit sets it when a tab upgrades; drawn here too, a screen reader
      // reads tabs before it does (the keyboard: `Tabs`' stand-in).
      role: 'tab',
      'data-value': value,
      'data-active': open || undefined,
      selected: open,
      'aria-selected': open ? 'true' : 'false',
      id,
      'aria-controls': controls,
      className: TAB_CLASS,
      style: { ...TAB, ...style },
    },
    // One box for the label and whatever follows it (a pending dot).
    <span>{children}</span>
  )
}

export function TabPanel({
  value,
  children,
  style,
}: {
  value: string
  children: ReactNode
  style?: CSSProperties
}) {
  const open = useContext(OpenTab).value === value
  return createElement(
    'st-tab-panel',
    // The kit sets the role when a panel upgrades; drawn here too, for before.
    { role: 'tabpanel', selected: open, hidden: !open || undefined, style },
    open ? children : null
  )
}
