import type { ReactNode } from 'react'
import { createElement, useEffect, useRef } from 'react'

/**
 * SWITCH — a setting that is on or off, drawn as one: a track whose block
 * slides to the right and fills ink when on. The kit's `st-switch`
 * (srdtown/ui), drawn in SU's look by `.su-switch` (styles/partials/switch.css);
 * its words, beside the track, never change.
 *
 * Controlled: a press asks `onChange` for the other state and the switch stays
 * where it was until `checked` changes, so a setting that saves first shows
 * only what the server took. Set `disabled` while it saves.
 *
 * The element (and Lit under it) loads when a switch first mounts, never on
 * the app's way in (`app-bundle-budget.e2e.ts`); it upgrades in place.
 *
 * For a standing setting (share a pattern on the Reference). A press that acts
 * on a sheet or a view is a `Toggle`; one of several is a `Radio` or
 * `Segmented`.
 */
export function Switch({
  checked,
  disabled = false,
  onChange,
  children,
}: {
  checked: boolean
  disabled?: boolean
  /** The state a press asks for. */
  onChange: (next: boolean) => void
  /** Its words: what is on when it is on. */
  children: ReactNode
}) {
  const host = useRef<HTMLElement & { checked?: boolean; disabled?: boolean }>(null)
  const asked = useRef({ checked, onChange })
  asked.current = { checked, onChange }

  useEffect(() => {
    import('srdtown/ui/switch').catch(() => undefined)
  }, [])

  useEffect(() => {
    const node = host.current
    if (!node) return
    const press = (event: Event) => {
      // Only the switch's own press: a change from its words is not one.
      if (event.target !== node) return
      event.preventDefault()
      asked.current.onChange(!asked.current.checked)
    }
    node.addEventListener('change', press)
    return () => node.removeEventListener('change', press)
  }, [])

  useEffect(() => {
    const node = host.current
    if (!node) return
    node.checked = checked
    node.disabled = disabled
  }, [checked, disabled])

  return createElement(
    'st-switch',
    {
      ref: host,
      className: 'su-switch',
      checked: checked || undefined,
      disabled: disabled || undefined,
    },
    children
  )
}
