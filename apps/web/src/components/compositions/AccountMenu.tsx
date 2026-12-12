import { ChevronDown } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { createElement, Fragment, useEffect } from 'react'
import { iconSize } from '../../design/tokens'
import { compositionsCopy } from '../../messages/components-compositions'
import { Avatar } from '../atoms/Avatar'
import { MenuRow, MenuSeparator, MenuTrigger } from '../atoms/MenuParts'

/**
 * AccountMenu — who is signed in, at the Union bar's end, the same on both
 * tools: the app's bar and the SRD's.
 *
 * The trigger shows the player's display name beside their Discord avatar on
 * a square chip (two initials when there is no avatar, or it will not load); it
 * opens a menu holding the player's own places, **Your Games** and
 * **Training Bay** (their pilots, mechs and crawlers; glossary §2), then **Settings** and
 * **Sign out**, then **About** and
 * **Changelog**, and in the app **Suggest or report** (ADR-057). The `compact` form is the avatar alone, for the phone's header
 * row, which has no room for a name.
 *
 * The menu is `srdtown/ui`'s `st-account-menu` in its `native` mode: the
 * trigger and the rows are this site's own (`HeaderMenu`'s look, which the
 * bar's other menus wear), and the element runs the menu-button pattern
 * around them (ARIA, keys, typeahead, focus, closing). Its panel wears the
 * paper popup surface (`.su-account-menu`, `styles/partials/containers.css`).
 *
 * Presentational: each app hands in the identity and what the rows do. The
 * App reads `api.account.me` and signs out in place; the SRD, which has no
 * backend, reads the account hint (`src/lib/accountHint`) and sends
 * Settings and Sign out to the app. With no name yet (a cold start offline)
 * the trigger reads "Account" over a generic glyph rather than guessing.
 */

type AccountMenuProps = {
  /** The player's display name; null while it is unknown. */
  name: string | null
  avatarUrl: string | null
  /** Avatar only — the phone's header row. */
  compact?: boolean
  /** Your Games and the Training Bay: each app routes there its own way. */
  onGames: () => void
  onTrainingBay: () => void
  onSettings: () => void
  onSignOut: () => void
  /** The shared doc pages, on the SRD. */
  aboutHref: string
  changelogHref: string
  /** Opens "Suggest or report"; the app's only, so the SRD's menu has no such row. */
  onFeedback?: () => void
}

// The name wears the masthead's caps, as every word on the bar does.
// Truncated so a long one cannot push the nav into the brand.
const NAME = {
  maxWidth: '12em',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} satisfies CSSProperties

type Row = { id: string; label: string; onSelect: () => void }

export function AccountMenu({
  name,
  avatarUrl,
  compact = false,
  onGames,
  onTrainingBay,
  onSettings,
  onSignOut,
  aboutHref,
  changelogHref,
  onFeedback,
}: AccountMenuProps) {
  useEffect(() => {
    // The class is used, so no bundler drops the module that defines it.
    import('srdtown/ui/account-menu')
      .then(({ StAccountMenu }) => StAccountMenu)
      .catch(() => undefined)
  }, [])

  const label =
    name === null ? compositionsCopy('accountMenu') : compositionsCopy('accountMenuFor', { name })
  const sections: Row[][] = [
    [
      { id: 'games', label: compositionsCopy('yourGames'), onSelect: onGames },
      { id: 'training-bay', label: compositionsCopy('trainingBay'), onSelect: onTrainingBay },
    ],
    [
      { id: 'settings', label: compositionsCopy('settings'), onSelect: onSettings },
      { id: 'sign-out', label: compositionsCopy('signOut'), onSelect: onSignOut },
    ],
    [
      {
        id: 'about',
        label: compositionsCopy('about'),
        onSelect: () => window.location.assign(aboutHref),
      },
      {
        id: 'changelog',
        label: compositionsCopy('changelog'),
        onSelect: () => window.location.assign(changelogHref),
      },
      ...(onFeedback === undefined
        ? []
        : [{ id: 'feedback', label: compositionsCopy('suggestOrReport'), onSelect: onFeedback }]),
    ],
  ]

  const rows: ReactNode[] = sections.map((section, index) => (
    <Fragment key={section[0]?.id}>
      {index > 0 && <MenuSeparator />}
      {section.map((row) => (
        <MenuRow key={row.id} onSelect={row.onSelect}>
          {row.label}
        </MenuRow>
      ))}
    </Fragment>
  ))

  return createElement(
    'st-account-menu',
    { native: true, label, className: 'su-account-menu' },
    <MenuTrigger label={label}>
      <Avatar src={avatarUrl} name={name ?? ''} size={compact ? 32 : 28} />
      {!compact && <span style={NAME}>{name ?? compositionsCopy('account')}</span>}
      {!compact && <ChevronDown size={iconSize.mini} aria-hidden="true" />}
    </MenuTrigger>,
    rows
  )
}
