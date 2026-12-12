import type { ReactElement, ReactNode } from 'react'
import { createElement, isValidElement, useContext, useEffect } from 'react'
import { InsidePeekContext } from './insidePeek'

type TooltipProps = {
  /** The content it explains: an element is described as itself; text is wrapped in a `<span>`. */
  children: ReactNode
  /** A few words: what the content means. */
  content: string
}

/**
 * Tooltip — a few words over a value on hover and keyboard focus: the kit's
 * `st-tooltip` (srdtown/ui), whose bubble opens in the top layer so a card
 * never clips it, drawn as SU's ink popup by `.su-tooltip`
 * (styles/partials/tooltip.css). It also sets the words as the content's
 * accessible description.
 *
 * The element (and Lit under it) loads when a tooltip first mounts, never on a
 * page's way in (`reference-bundle-budget.e2e.ts`): islands mount only once a
 * reader reaches for them.
 */
export function Tooltip({ children, content }: TooltipProps) {
  // Terminal law: inside a tooltip popup, a nested tooltip renders bare.
  const insidePeek = useContext(InsidePeekContext)
  useEffect(() => {
    // A chunk that fails to load (a stale deploy) leaves the value plain.
    if (!insidePeek) import('srdtown/ui/tooltip').catch(() => undefined)
  }, [insidePeek])
  if (insidePeek) return <>{children}</>
  const trigger: ReactElement = isValidElement(children) ? children : <span>{children}</span>
  return createElement('st-tooltip', { className: 'su-tooltip', text: content }, trigger)
}
