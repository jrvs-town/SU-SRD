import type { CSSProperties, ElementType, ReactNode } from 'react'
import type { RefEntity, RefMetaEntity, RefObjectAnyPattern } from 'salvageunion-reference'
import { resolveProvenance, toEntityModel } from 'salvageunion-reference'
import { foregroundOn } from '../../design/contrast'
import { borderWidth, color, layer, shadow, space } from '../../design/tokens'
import { entityHref } from '../../lib/entityHref'
import { referenceEntityCopy } from '../../messages/components-reference-entity'
import type { CSSVarStyle } from '../../styles/cssVars'
import { ChapterBand } from '../atoms/ChapterBand'
import { CloseButton } from '../atoms/CloseButton'
import type { ChapterTone } from '../atoms/chapterBandColor'
import { CHAPTER_BAND_COLOR } from '../atoms/chapterBandColor'
import { DialogClose, DialogTitle } from '../containers/dialogParts'
import { ModalShell } from '../containers/ModalShell'
import { KindLabel } from '../entity'
import { useReferenceLinks } from '../entity/entitySurfaceContext'
import { EntityCardIdentityFooter } from './card/EntityCardIdentityFooter'
import { EntityPageStamps } from './card/EntityPageStamps'
import { resolveCardTone } from './card/entityCardTone'
import { resolveEntityPageMeta } from './card/entityPage'
import { isLegalStartingPatternOf } from './card/legalStartingPattern'
import { textBand } from './referenceEntityHelpers'

type EntityDetailDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The entity the Page is of: its band and its foot read it. */
  entity: RefMetaEntity
  /** The Page is of this pattern of `entity` (a chassis's), not of `entity` itself. */
  pattern?: RefObjectAnyPattern
  /**
   * The Page's title, notched into its band, and the dialog's name: the
   * entity's name, a pattern's quoted name, an action without its host's
   * ` (Host)` suffix.
   */
  title: string
  /** The Page's body: the card at `presentation="page"`. */
  children: ReactNode
}

/**
 * The close stamp's placement and paper edge. Its ink fill and hover are
 * Button's `ink` variant.
 *
 * The lift (`shadow.lift`, chrome K4) is inline on purpose: the `shadow-lg`
 * utility it replaced sat in a layer above `.su-focus-ring:focus-visible`, so
 * the stamp always wore its shadow — and an inline value keeps exactly that.
 */
const closeStyle = {
  position: 'absolute',
  top: `-${space[8]}`,
  right: `-${space[8]}`,
  zIndex: layer.menu,
  borderWidth: borderWidth.pill,
  borderColor: color.paper,
  color: color.paper,
  boxShadow: shadow.lift,
} satisfies CSSProperties

/**
 * The page itself: the page ground the band's notch is cut from, in an ink
 * frame so it reads off the backdrop, scrolling as one sheet (band, body and
 * foot together) when it outgrows the viewport.
 */
const pageStyle = {
  // The foot's source cut-out wears this ground too (Source 2).
  '--su-foot-ground': 'var(--color-wk-bg)',
  backgroundColor: color.wkBg,
  borderColor: color.ink,
  borderStyle: 'solid',
  borderWidth: borderWidth.chrome,
  display: 'flex',
  flexDirection: 'column',
  // The popup's cap (`ModalShell`'s 100dvh - 4rem) less its 12px gutters above
  // and below (`.su-entity-dialog`), which hold the close stamp's straddle.
  maxHeight: 'calc(100dvh - 5.5rem)',
  overflowY: 'auto',
  overscrollBehavior: 'contain',
} satisfies CSSVarStyle

/**
 * The band a Page wears: the entity's own tone, as its card's head and Compact
 * wear it (a gear's tech level, an ability's tier, the crawler pink's deeper
 * text band), and the ink band of a thing you do that has no tone (an
 * action). The SRD's route picks its chapter's band where the entity has no
 * tone of its own; a dialog has no chapter, so the tone is the band.
 */
function pageBand(entity: RefMetaEntity): { tone: ChapterTone; fill?: string } {
  const schemaName =
    'schemaName' in entity && typeof entity.schemaName === 'string' ? entity.schemaName : undefined
  if (!schemaName || schemaName === 'actions') return { tone: 'ink' }
  const tone = resolveCardTone(schemaName as Parameters<typeof resolveCardTone>[0], entity)
  const fill = textBand(tone.bgColor ?? tone.bg)
  return fill ? { tone: 'rules', fill } : { tone: 'rules' }
}

/**
 * The Page inside the dialog (EDL Form 5): the chapter band with the title
 * notched in and the chips clustered beside it (E20), the body, and the foot, in the band's colour, its
 * citations on one line in the card footer's plain text ("Workshop Manual · p.128"). A
 * pattern's Page leads the cluster with its chassis (`PATTERN OF | Mule`), the
 * relation `Tag` the SRD's pattern page carries: the surface opens it (The app's
 * Page opener, so in the dialog) and Peeks it. Its own component so a closed
 * dialog resolves none of it: a list renders a dialog per Compact.
 *
 * The entity picker's middle column (`EntitySearcherFocus`) is this Page too,
 * outside a dialog: it names its own heading element (`titleAs`).
 */
export function EntityDetailPage({
  entity,
  pattern,
  title,
  titleAs = DialogTitle,
  titleSize,
  credit,
  children,
}: Pick<EntityDetailDialogProps, 'entity' | 'pattern' | 'title' | 'children'> & {
  /**
   * A user-made entity's credit ("Your design"), in the place of the book
   * citation and the Reference link: it has no page in either (ruleset §3.9).
   */
  credit?: ReactNode
  /** The title's element: the dialog's title by default. */
  titleAs?: ElementType
  /** The notched title's size, where the band is narrower than a page (`ChapterBand`'s). */
  titleSize?: string
}) {
  const meta = resolveEntityPageMeta(entity, pattern)
  const band = pageBand(entity)
  const bandColor = band.fill ?? CHAPTER_BAND_COLOR[band.tone]
  const provenance = resolveProvenance(entity, pattern)
  // The app's way to the Reference is the Page's own title (and its foot's
  // books): a user-made entity and a pattern have no page of their own there.
  const referenceLinks = useReferenceLinks() && credit === undefined
  const referenceHref = referenceLinks && !pattern ? entityHref(entity as RefEntity) : undefined
  const parent = pattern ? toEntityModel(entity, undefined, { pattern }).parent : undefined
  return (
    <>
      <ChapterBand
        // The band's title names the dialog (`ModalShell`'s `ownTitle`).
        as={titleAs}
        titleSize={titleSize}
        tone={band.tone}
        fill={band.fill}
        aside={
          <EntityPageStamps
            meta={meta}
            legalStartingPattern={isLegalStartingPatternOf(pattern)}
            parent={parent}
          />
        }
        asideAt="notch"
        lead={
          // An ability's level, left of its title as its Compact sets it: just the number.
          meta.numeral && (
            <>
              <span className="su-sr-only">{referenceEntityCopy('level')} </span>
              {meta.numeral}
            </>
          )
        }
      >
        {referenceHref ? (
          // A Reference page, never the app's route: a plain anchor.
          <a className="su-page-title-link" href={referenceHref}>
            {title}
          </a>
        ) : (
          title
        )}
        <KindLabel kind={meta.typeLabel} />
      </ChapterBand>
      <div className="su-entity-dialog__body">{children}</div>
      {/* The foot wears the band, edge to edge with no ink rule, and names no
          kind (ruleset Source 2, E9). */}
      <EntityCardIdentityFooter
        provenance={credit === undefined ? provenance : undefined}
        outwardBooks={referenceLinks}
        credit={credit}
        size="full"
        band={{ bandColor, onBand: foregroundOn(bandColor, 'ink') }}
        grain={band.tone === 'ink' ? 'paper' : 'ink'}
      />
    </>
  )
}

/**
 * `EntityDetailDialog` — the app's detail view, which is the Page (EDL Form 5,
 * E5): the backdrop, the kitty-cornered SRD black-stamp close button, and the
 * Page itself — the entity's band, `children` as its body (the card at
 * `presentation="page"`) and its foot citation. Both the entity path
 * (`useDetailModal`) and a level-2 Mini (`NestedCards`) open it, so every
 * detail view in the app is the same Page.
 */
export function EntityDetailDialog({
  open,
  onOpenChange,
  entity,
  pattern,
  title,
  children,
}: EntityDetailDialogProps) {
  return (
    // Bare: the Page owns its frame and its close stamp, at the page width
    // (72rem); `.su-entity-dialog` holds the 12px gutters the stamp straddles into.
    <ModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      // Described by its kind, never a generic line (r5 C11): the band names it.
      description={resolveEntityPageMeta(entity, pattern).typeLabel || title}
      ownTitle
      width="page"
      bare
    >
      {/* Overflow lives on the page so the close button (a sibling) isn't
          clipped by it. The SRD black-stamp square button is
          kitty-cornered, straddling the page's top-right corner. */}
      <div className="su-entity-dialog">
        <div style={{ position: 'relative' }}>
          {/* The SRD black stamp: CloseButton's ink stamp, with a paper edge
              so it reads off the band it straddles. */}
          <DialogClose render={<CloseButton look="stamp" style={closeStyle} />} />
          <article style={pageStyle}>
            <EntityDetailPage entity={entity} pattern={pattern} title={title}>
              {children}
            </EntityDetailPage>
          </article>
        </div>
      </div>
    </ModalShell>
  )
}
