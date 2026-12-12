import type { ElementType, ReactNode } from 'react'
import { createElement, useEffect, useId, useRef } from 'react'
import { citeLine } from 'salvageunion-reference'
import { bookHrefs } from '../../lib/bookHref'
import { cn } from '../../lib/cn'
import { SITE_NAME } from '../../lib/documentHead'
import { compositionsCopy } from '../../messages/components-compositions'
import { Button } from '../atoms/Button'
import { ChapterFoot } from '../atoms/ChapterFoot'
import { CiteLine } from '../atoms/CiteLine'
import { capsLabel } from '../atoms/capsLabel'
import { FOCUS_RING } from '../atoms/interaction'
import type { Area } from '../unionBar/areaNav.model'
import { AREA_NAV } from '../unionBar/areaNav.model'

/**
 * Footer — where every page of both tools ends, as the Workshop Manual's pages
 * do (one product, so one foot): ONE band in the Union bar's ink-deep with
 * paper flecks (chrome K13).
 *
 * - **A show page** (entity, pattern, roll table) merges its entity
 *   foot into it: the citation on one line, the book first and each reprint
 *   after a `//` (`Workshop Manual · p.65 // … (CR) · p.37`, `citeLine`), in
 *   the same words a card's foot cites it, text, never chips, and no kind
 *   (ruleset Source 2, E9). It has no ink rule: the band's colour runs edge
 *   to edge. A player-made page (a saved pattern) puts its `credit` there
 *   instead: "Homebrew // Made by alxjrvs".
 * - **Every page** carries the site's map, a column an area of the Union bar
 *   (its links as the bar lists them) and the site's own pages (`links`,
 *   through `LinkComponent`); under it the licence's required legal text
 *   and, at the row's end, the family's stamps (`Marks`) and the "Powered by
 *   Salvage" mark, reversed to paper on a ground that prints paper.
 */

/** One printing a book page cites: the book (and booklet), and its page. */
type FooterPrinting = { book: string; page?: number; source?: string }

/** A show page's foot: its printings, cited in the footer, and the page measure. */
export type FooterFoot = {
  /** Where it is printed: the book first, then each reprint. */
  printings?: readonly FooterPrinting[]
  /**
   * A player-made page's credit, in the place the printings take (ruleset
   * §3.9): "Homebrew // Made by alxjrvs". It has no page in any book to cite,
   * so it replaces them.
   */
  credit?: string
  /** The inner row's max width, matching the page's own measure. */
  measure?: string
  /** The page's web address, printed beside the citation on paper alone (r5 E9). */
  address?: string
}

type FooterLink = { label: string; href: string }

type FooterProps = {
  /** The tool's own pages, same tab, underlined in the band's ink (or paper). */
  links: readonly FooterLink[]
  /** URL for the "Powered by Salvage" mark, from the app's public dir. */
  poweredBySalvageUrl: string
  /** A show page's foot. Absent, or with no printings → the licence row alone. */
  foot?: FooterFoot
  /** Link component for the tool's pages. Defaults to a plain anchor. */
  LinkComponent?: ElementType
}

/** The measure when the host passes none: the app's (the SRD passes its page measure). */
const SITE_MEASURE = '85rem'

/** A column's head: caption caps over its links. */
const HEAD = cn('su-footer__head', capsLabel({ size: 'caption', tracking: 'caps' }))

/**
 * The licence's required legal text, word for word (Salvage Union Open Game
 * Licence 1.0b, "Required Legal Text": licensees "must include the following
 * legal text in their products"), and the artwork notice: the OGL does not
 * cover the art, which both tools reproduce under a separate special permission.
 *
 * No links: a prose link must be an `InlineRef`, which paints rust (ruleset
 * §3.1), and the band holds no action. The About pages link the licence.
 */
function Legal() {
  return (
    <div className="su-footer__legal">
      <p>{compositionsCopy('unofficialFanProject', { site: SITE_NAME })}</p>
      <p>{compositionsCopy('salvageUnionIsCopyrightedBy')}</p>
    </div>
  )
}

/**
 * One column of the map: its area's name over its links, in the band's text.
 * The name is a caption, not a heading: the page's outline (and its section
 * links, `headingAnchors`) ends with the page.
 */
function Column({
  title,
  label,
  children,
}: {
  title: string
  /** A landmark's name: the column is a `nav` (the site's own pages). Without it, a named list. */
  label?: string
  children: ReactNode
}) {
  const id = useId()
  const list = (
    <ul className="su-footer__links" aria-labelledby={label ? undefined : id}>
      {children}
    </ul>
  )
  return label ? (
    <nav aria-label={label} className="su-footer__column">
      <p className={HEAD} aria-hidden="true">
        {title}
      </p>
      {list}
    </nav>
  ) : (
    <div className="su-footer__column">
      <p className={HEAD} id={id}>
        {title}
      </p>
      {list}
    </div>
  )
}

/** The site's map: the Union bar's areas, then the site's own pages. */
function Directory({
  links,
  LinkComponent,
}: {
  links: readonly FooterLink[]
  LinkComponent: ElementType
}) {
  return (
    <div className="su-footer__directory su-grid">
      {(Object.keys(AREA_NAV) as Area[]).map((key) => (
        // Each column titled as the Union bar's tab is (`AppBar`).
        <Column
          key={key}
          title={key === 'reference' ? compositionsCopy('reference') : AREA_NAV[key].name}
        >
          {AREA_NAV[key].links.map((link) => (
            <li key={link.href}>
              <a href={link.href} className={cn('su-footer__link', FOCUS_RING)}>
                {link.label}
              </a>
            </li>
          ))}
        </Column>
      ))}
      <Column title={SITE_NAME} label={compositionsCopy('site')}>
        {links.map((link) => (
          <li key={link.href}>
            <LinkComponent href={link.href} className={cn('su-footer__link', FOCUS_RING)}>
              {link.label}
            </LinkComponent>
          </li>
        ))}
        {/* The one "Install app" control: drawn only while the browser
              holds an install to offer (the kit's `st-install-prompt`, given
              the offer by `runtime/installPrompt.ts`). A quiet `Button` in the
              links' dress (`footer.css`), never rust: the band holds no action. */}
        <li className="su-footer__install">
          {createElement(
            'st-install-prompt',
            // `true`, not '': React sets it as the element's property once it is defined.
            { native: true },
            <Button variant="quiet" size="compact">
              {compositionsCopy('installApp')}
            </Button>
          )}
        </li>
        {/* iOS has no install dialog to open: there the same words open
              one line saying where its own is (`footer.css` draws it on iOS
              alone, outside an installed app). */}
        <li className="su-footer__install-how">
          <details>
            <summary className={cn('su-footer__link', FOCUS_RING)}>
              {compositionsCopy('installApp')}
            </summary>
            <p>{compositionsCopy('installHow')}</p>
          </details>
        </li>
      </Column>
    </div>
  )
}

function Mark({ src }: { src: string }) {
  return (
    /*
      Square, 40px, with its box declared 1:1 so nothing reflows as it loads:
      a wrong `width`/`height` ratio causes the very shift it exists to
      prevent. The source is 192px (4x DPR headroom). On a ground that
      prints paper the black mark reverses to paper, as Leyline's white one
      is (`--su-foot-mark`).
    */
    <img
      src={src}
      alt={compositionsCopy('poweredBySalvage')}
      className="su-footer__mark"
      width={40}
      height={40}
      // Below the fold on every page. Lazy also stops React's SSR from
      // hoisting a `<link rel="preload">` for it into every reference page's `<head>`,
      // where it competed with the fonts and the hero art.
      loading="lazy"
      decoding="async"
    />
  )
}

/** How far below the window the footer starts loading its stamps' elements. */
const STAMPS_MARGIN = '200px'

/**
 * How long the footer stays mounted after it first comes near the window
 * before its stamps load. A route that hides the footer once it is ready
 * (Play) mounts it for a moment on the way in; the stamps must not load for
 * that moment.
 */
const STAMPS_SETTLE_MS = 1500

/**
 * Defines the stamps' elements once the footer has come near the window and
 * stayed mounted (`STAMPS_SETTLE_MS`). The observer stops at the first
 * crossing, so the timer is set once.
 * They are the last thing on every page, so the app's routes load them only
 * when the footer is about to show, never on the way in
 * (`app-bundle-budget.e2e.ts`). Their boxes are sized beforehand
 * (`footer.css`), so nothing moves when they draw.
 */
function useStampElements(marks: { current: HTMLElement | null }) {
  useEffect(() => {
    const node = marks.current
    if (!node) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const define = () => {
      timer = setTimeout(() => {
        void import('srdtown/ui/jrvs-works-stamp')
        void import('@randsum/ui/rolls-by')
      }, STAMPS_SETTLE_MS)
    }
    if (typeof IntersectionObserver === 'undefined') {
      define()
      return () => clearTimeout(timer)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        define()
      },
      { rootMargin: STAMPS_MARGIN }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [marks])
}

/**
 * The row's end: Rolls by RANDSUM (`@randsum/ui`) and then the JRVS.works stamp
 * (`srdtown/ui`), the marks every JRVS.works site that rolls dice carries,
 * then the "Powered by Salvage" mark. The stamps are shorter than the mark, so
 * the row is as tall as it was without them (`footer.css`). Each is a web
 * component in the band's text colour. A reference page's build fills their
 * shadow roots in (`astro/lib/stamps.ts`), so they show with no script; the
 * app defines them as the footer nears the window (`useStampElements`).
 */
function Marks({ src }: { src: string }) {
  const marks = useRef<HTMLDivElement>(null)
  useStampElements(marks)
  return (
    <div className="su-footer__marks" ref={marks}>
      {createElement('randsum-rolls-by', { className: 'su-footer__stamp' })}
      {createElement('st-jrvs-works-stamp', { className: 'su-footer__stamp' })}
      <Mark src={src} />
    </div>
  )
}

export function Footer({ links, poweredBySalvageUrl, foot, LinkComponent = 'a' }: FooterProps) {
  const measure = foot?.measure ?? SITE_MEASURE
  const printed = citeLine(foot?.printings ?? [])
  const citation =
    foot?.credit ??
    (printed ? <CiteLine text={printed} hrefs={bookHrefs(foot?.printings ?? [])} /> : undefined)
  const address = foot?.address ? <p className="su-footer__address">{foot.address}</p> : null
  return (
    <footer className="su-footer">
      <ChapterFoot
        measure={measure}
        cite={
          citation || address ? (
            <>
              {citation ? <p className="su-footer__citation">{citation}</p> : null}
              {address}
            </>
          ) : undefined
        }
        lead={<Directory links={links} LinkComponent={LinkComponent} />}
        start={<Legal />}
        end={<Marks src={poweredBySalvageUrl} />}
      />
    </footer>
  )
}
