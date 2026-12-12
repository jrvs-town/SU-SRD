import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { FOCUS_RING } from './interaction'
import { ITEM, ITEM_LABEL, SEPARATOR, TRIGGER, TRIGGER_CAPS } from './menuLook'

/**
 * MenuParts — a masthead menu drawn by this site and run by `srdtown/ui`'s
 * `st-account-menu` in its `native` mode (`compositions/AccountMenu.tsx`):
 * the trigger, a row and the rule between groups, in `HeaderMenu`'s look
 * (`menuLook.ts`). The element gives the trigger its `aria-haspopup` and
 * `aria-expanded`, wraps the rows in its `role="menu"` panel, and runs the
 * keys (arrows, Home, End, typeahead, Enter, Space, Escape) and focus; a row
 * does what its click does.
 */

/** An `<hr>`, drawn as HeaderMenu's rule rather than the browser's. */
const RULE = { ...SEPARATOR, border: 'none' } satisfies CSSProperties

/** The bar's menu button, in the element's `trigger` slot. */
export function MenuTrigger({ label, children }: { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      slot="trigger"
      className={cn('su-header-menu-trigger', FOCUS_RING, TRIGGER_CAPS)}
      style={TRIGGER}
      aria-label={label}
    >
      {children}
    </button>
  )
}

/** One row: the element highlights it (`data-highlighted`) and moves focus to it. */
export function MenuRow({ children, onSelect }: { children: ReactNode; onSelect: () => void }) {
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the menu element handles Enter and Space, then clicks the row
    <div
      role="menuitem"
      tabIndex={-1}
      className="su-header-menu-item"
      style={ITEM}
      onClick={onSelect}
    >
      <span style={ITEM_LABEL}>{children}</span>
    </div>
  )
}

/** The rule between two groups of rows. */
export function MenuSeparator() {
  return <hr style={RULE} />
}
