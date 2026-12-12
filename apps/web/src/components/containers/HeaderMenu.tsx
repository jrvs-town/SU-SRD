import { Menu } from '@base-ui/react/menu'
import { ChevronDown, Ellipsis } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Fragment } from 'react'
import { iconSize, layer, space } from '../../design/tokens'
import { cn } from '../../lib/cn'
import { buttonVariants } from '../atoms/buttonVariants'
import { Eyebrow } from '../atoms/Eyebrow'
import { FOCUS_RING } from '../atoms/interaction'
import { ITEM, ITEM_LABEL, SEPARATOR, TRIGGER, TRIGGER_CAPS } from '../atoms/menuLook'
import { POPUP_SURFACE } from '../atoms/popupSurface'
import { SegmentedOption } from '../atoms/Segmented'
import { useOverlayRoot } from './dialogContext'

/**
 * HeaderMenu — a dropdown menu for the masthead's action slot (`AppBar`'s
 * `actions`, the mobile cluster beside the hamburger).
 *
 * Base UI's `Menu` supplies the menu-button contract, so nothing here
 * re-implements it: the trigger is a real `<button>` with
 * `aria-haspopup="menu"` and `aria-expanded`, the popup is `role="menu"` with
 * `role="menuitem"` rows, arrow keys and typeahead move between them, Enter or
 * Space activates one, and Escape or an outside press closes the menu and puts
 * focus back on the trigger.
 *
 * ## Data, not children
 *
 * Compacts are `sections` of plain `{ id, label, hint?, onSelect }` records, with a
 * rule drawn between sections. That keeps the menu ignorant of what a row DOES
 * — its callers hand in closures over the router and the session — while
 * the menu owns every pixel of the row. The trigger's and rows' static look is
 * `atoms/menuLook.ts`, which the account menu (`compositions/AccountMenu.tsx`,
 * run by the kit's `st-account-menu`) wears too, so the bar's menus cannot
 * drift apart.
 *
 * A row with no `onSelect` is `disabled`: it is how an empty state ("No games
 * yet") or a loading row stays inside the `role="menu"` tree as a real, inert
 * menuitem rather than as loose text a screen reader would skip.
 *
 * ## Styling
 *
 * The trigger is the masthead's paper-on-ink nav-link treatment, so it sits
 * beside the bar's links as one of them. The second surface is a shelf item's
 * "⋯" in the Training Bay: `variant="overflow"` draws the trigger as an
 * action chip (Button's `mini` rung) with the ellipsis glyph, the last chip on
 * a listed unit's line, and a row with
 * `tone: 'danger'` (Delete…) reads in the danger colour. Colour lives
 * in `.su-header-menu-trigger` / `.su-header-menu-item` (`styles/partials/containers.css`)
 * because it changes on hover, on open and on highlight (resting value included — the per-property split rule);
 * everything static is a style object.
 */

export type HeaderMenuItem = {
  /** Stable key. */
  id: string
  label: ReactNode
  /** A quieter second line (a role, a count). Announced after the label. */
  hint?: ReactNode
  /** Runs on click, Enter or Space; the menu closes afterwards. Omit for an inert row. */
  onSelect?: () => void
  /** `danger` for a row that destroys something (Delete…). */
  tone?: 'danger'
}

type HeaderMenuProps = {
  /** What the trigger shows: text, an `Avatar`, or both. */
  trigger: ReactNode
  /**
   * The trigger's accessible name, when its visible content is not one — an
   * avatar-only trigger. When the trigger shows text, include that text here
   * too (WCAG 2.5.3, label in name).
   */
  label?: string
  /** Compacts, grouped; a rule separates each non-empty section from the next. */
  sections: HeaderMenuItem[][]
  /** Draw the ▾ after the trigger content. On by default; off for an avatar-only trigger. */
  chevron?: boolean
  /**
   * The menu is where you are: the trigger takes the nav links' here-state
   * (`aria-current`, full paper and a rule beneath), as a link to this page would.
   */
  active?: boolean
  /**
   * `masthead` (default) — the Union bar's nav-link trigger. `overflow` — the
   * ⋯ (`Ellipsis`) action chip (a listed unit's menu, its Compact's last chip; a
   * bar's ⋯ at `size="compact"`); it shows the glyph, so pass `label` to
   * name it, and `trigger` is not drawn. `button` —
   * the shared Button as an action chip, for a menu that is a section's action
   * (a shelf's "+ From a mech"). `segment` — one option of a `Segmented`
   * control whose choice is a menu (Play's "Boarded · <mech> ▾"), pressed when
   * `pressed`.
   */
  variant?: 'masthead' | 'overflow' | 'button' | 'segment'
  /** Extra classes for the trigger of the `button` and `overflow` variants. */
  className?: string
  /**
   * The `button` and `overflow` variants' Size: `mini` (default), an action
   * chip; `compact` where it sits on a line of Compact controls (Play's bar,
   * ruleset §4.7); `full` on a line of Full ones (a wizard's action bar). Its
   * glyphs take the same Size (`iconSize`, chrome K11).
   */
  size?: 'mini' | 'compact' | 'full'
  /** The `segment` trigger is pressed (its `SegmentedOption`'s): its option is the chosen one. */
  pressed?: boolean
  /** The trigger opens nothing (a `segment` with nothing to choose). */
  disabled?: boolean
  /** Told when the menu opens or closes: a row that names what it will do asks then (a sheet's Undo). */
  onOpenChange?: (open: boolean) => void
}

// The overflow trigger is an action chip, Button's `mini` rung, so it
// sits among a Compact's chips at their height. Only its open state, the inverse
// plate, is `.su-header-menu-trigger--overflow`'s.
const overflowTriggerClass = (size: 'mini' | 'compact' | 'full') =>
  cn(buttonVariants({ size }), 'su-header-menu-trigger--overflow')

const POSITIONER = {
  // Above the masthead (z-50) and the sticky sheet bars beneath it.
  zIndex: layer.menu,
} satisfies CSSProperties

// The paper popup surface every floating panel shares (`POPUP_SURFACE`).
const POPUP = {
  ...POPUP_SURFACE.paper,
  boxSizing: 'border-box',
  // Long game lists scroll inside the popup rather than off the screen.
  maxHeight: 'var(--available-height)',
  maxWidth: 'min(320px, var(--available-width))',
  minWidth: '200px',
  outline: 'none',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
  padding: `${space[4]} 0`,
} satisfies CSSProperties

export function HeaderMenu({
  trigger,
  label,
  sections,
  chevron = true,
  active = false,
  variant = 'masthead',
  className,
  size = 'mini',
  pressed,
  disabled,
  onOpenChange,
}: HeaderMenuProps) {
  // In an open modal dialog, the menu opens in it (the page under it is inert).
  const overlayRoot = useOverlayRoot()
  const filled = sections.filter((section) => section.length > 0)
  const overflow = variant === 'overflow'
  // The button variant is the shared Button's own classes, focus ring included;
  // the segment variant IS a `SegmentedOption` (its `render`), so `aria-pressed`
  // stays Segmented's (chrome K10).
  const triggerClass =
    variant === 'button'
      ? `${buttonVariants({ size })}${className ? ` ${className}` : ''}`
      : variant === 'segment'
        ? undefined
        : overflow
          ? cn(overflowTriggerClass(size), className)
          : `su-header-menu-trigger ${FOCUS_RING}`
  const triggerStyle = variant === 'masthead' ? TRIGGER : undefined

  return (
    <Menu.Root {...(onOpenChange ? { onOpenChange: (open: boolean) => onOpenChange(open) } : {})}>
      <Menu.Trigger
        className={variant === 'masthead' ? cn(triggerClass, TRIGGER_CAPS) : triggerClass}
        style={triggerStyle}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        disabled={disabled}
        render={
          variant === 'segment'
            ? ({ className: _className, children, ...props }) => (
                <SegmentedOption {...props} pressed={pressed === true}>
                  {children}
                </SegmentedOption>
              )
            : undefined
        }
      >
        {overflow ? (
          <Ellipsis size={iconSize[size]} aria-hidden="true" />
        ) : (
          <>
            {trigger}
            {chevron && <ChevronDown size={iconSize[size]} aria-hidden="true" />}
          </>
        )}
      </Menu.Trigger>
      <Menu.Portal container={overlayRoot}>
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={8}
          // Inside a dialog it is placed against the viewport, not the dialog,
          // whose overflow would clip it.
          positionMethod={overlayRoot ? 'fixed' : 'absolute'}
          style={POSITIONER}
        >
          <Menu.Popup style={POPUP}>
            {filled.map((section, index) => (
              <Fragment key={section[0]?.id}>
                {index > 0 && <Menu.Separator style={SEPARATOR} />}
                {section.map((item) => (
                  <Menu.Item
                    key={item.id}
                    className={
                      item.tone === 'danger'
                        ? 'su-header-menu-item su-header-menu-item--danger'
                        : 'su-header-menu-item'
                    }
                    style={ITEM}
                    disabled={item.onSelect === undefined}
                    onClick={item.onSelect}
                    // Typeahead matches on text; a node label falls back to the
                    // row's rendered text, which Base UI reads by default.
                    label={typeof item.label === 'string' ? item.label : undefined}
                  >
                    <span style={ITEM_LABEL}>{item.label}</span>
                    {item.hint != null && (
                      // The hint's colour flips with the row's highlight:
                      // `.su-header-menu-item__hint` comes after the tone class.
                      <Eyebrow tone="muted" className="su-header-menu-item__hint">
                        {/* The two lines are separate blocks visually; this keeps
                            them separate words in the accessible name too. */}
                        <span className="su-sr-only">, </span>
                        {item.hint}
                      </Eyebrow>
                    )}
                  </Menu.Item>
                ))}
              </Fragment>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
