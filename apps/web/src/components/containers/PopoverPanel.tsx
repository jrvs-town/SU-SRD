import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { createElement, useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { space } from '../../design/tokens'
import { POPUP_SURFACE } from '../atoms/popupSurface'

/**
 * PopoverPanel — a trigger and the small panel it opens beside it: the kit's
 * `st-popover` (srdtown/ui), drawn as SU's paper panel by default. Non-modal;
 * Escape (wherever focus is), a press outside it or the trigger close it, and
 * Escape puts focus back on the trigger. The trigger gains `aria-expanded`;
 * the panel is a group named by `label`. It opens in the top layer, beside its
 * trigger and flipped when there is no room, so no card clips it. The top
 * layer stands over every z-index, so the panel closes when a dialog opens
 * (as the press that answers it would have closed it anyway).
 *
 * The kit's panel draws nothing of its own here (`.su-popover`,
 * styles/partials/popover.css): SU's chrome is the panel box inside it.
 *
 * For a panel of arbitrary controls (The app's sheet "⋯" overflow), a stat's
 * provenance ledger (`StatProvenance`) and a cargo tag's meaning. A list of
 * commands is a `HeaderMenu` (menu semantics, arrow keys).
 */

type PopoverPanelProps = {
  /** The button that opens the panel. */
  trigger: ReactElement
  /** Names the panel. */
  label: string
  /** Mounted only while open. */
  children: ReactNode
  /** Hovering the trigger or the panel opens it too; leaving either closes it, unless a click kept it open. */
  openOnHover?: boolean
  /** Below its trigger (the default) or above it. */
  side?: 'top' | 'bottom'
  /** Flush to the trigger's end edge (the default), or centred on it. */
  align?: 'center' | 'end'
  /** The gap to the trigger, in px. */
  sideOffset?: number
  /** The panel's own chrome, in place of the paper panel's. */
  panelStyle?: CSSProperties
}

const PANEL = {
  ...POPUP_SURFACE.paper,
  alignItems: 'stretch',
  display: 'flex',
  flexDirection: 'column',
  gap: space[6],
  minWidth: '9rem',
  outline: 'none',
  padding: space[8],
} satisfies CSSProperties

/** The trigger's holder draws no box: the trigger lays out as if it stood alone. */
const TRIGGER_HOLDER = { display: 'contents' } satisfies CSSProperties

/** What a dialog is, Base UI's or a native one. */
const DIALOG = '[role="dialog"], [role="alertdialog"], dialog'

/** Loads the kit's element; a failed load (a stale deploy) is tried again on the next press. */
function define(): Promise<unknown> {
  return import('srdtown/ui/popover').catch(() => undefined)
}

export function PopoverPanel({
  trigger,
  label,
  children,
  openOnHover = false,
  side = 'bottom',
  align = 'end',
  sideOffset = 6,
  panelStyle = PANEL,
}: PopoverPanelProps) {
  const [shown, setShown] = useState(false)
  const [element, setElement] = useState<HTMLElement | null>(null)

  useEffect(() => {
    void define()
  }, [])

  useEffect(() => {
    if (element === null) return
    const toggle = (open: boolean) => {
      const own: unknown = Reflect.get(element, 'toggle')
      if (typeof own === 'function') own.call(element, open)
    }
    const toggled = (event: Event) => {
      if (event.target !== element) return
      setShown((event as CustomEvent<{ open: boolean }>).detail.open)
    }
    // A press before the kit's code arrived (or after its chunk failed) loads it, then opens.
    const pressed = (event: Event) => {
      if (customElements.get('st-popover') !== undefined) return
      if (!(event.target instanceof Element) || event.target.closest('[slot="trigger"]') === null)
        return
      void define().then(() => toggle(true))
    }
    // The kit's own Escape handles focus in the panel and a hover-opened panel;
    // this closes a clicked-open one wherever focus is, once the kit has had its turn.
    const escaped = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setTimeout(() => {
        if (!event.defaultPrevented && Reflect.get(element, 'open') === true) toggle(false)
      })
    }
    element.addEventListener('st-toggle', toggled)
    element.addEventListener('click', pressed)
    document.addEventListener('keydown', escaped)
    return () => {
      element.removeEventListener('st-toggle', toggled)
      element.removeEventListener('click', pressed)
      document.removeEventListener('keydown', escaped)
    }
  }, [element])

  // A dialog opening anywhere (a confirm one of the panel's controls asked for) closes the panel,
  // which would otherwise stand over it.
  useEffect(() => {
    if (!shown || element === null) return
    const watcher = new MutationObserver((records) => {
      const opened = records.some((record) =>
        [...record.addedNodes].some(
          (node) =>
            node instanceof Element &&
            !element.contains(node) &&
            (node.matches(DIALOG) || node.querySelector(DIALOG) !== null)
        )
      )
      const toggle: unknown = Reflect.get(element, 'toggle')
      if (opened && typeof toggle === 'function') toggle.call(element, false)
    })
    watcher.observe(document.body, { childList: true, subtree: true })
    return () => watcher.disconnect()
  }, [shown, element])

  const ref = useCallback((node: HTMLElement | null) => setElement(node), [])

  return createElement(
    'st-popover',
    {
      ref,
      class: 'su-popover',
      label,
      side,
      align,
      offset: sideOffset,
      hover: openOnHover || undefined,
    },
    // The kit finds the control in this holder (the site's own button, under a native st-button).
    <span slot="trigger" style={TRIGGER_HOLDER}>
      {trigger}
    </span>,
    // Portalled into the element itself: it is still the element's child (so the kit
    // slots it), but its markup is not nested in whatever holds the trigger (a <p>).
    shown && element !== null
      ? createPortal(
          <div role="presentation" style={panelStyle}>
            {children}
          </div>,
          element
        )
      : null
  )
}
