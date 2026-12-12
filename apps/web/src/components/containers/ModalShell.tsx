import type { CSSProperties, ReactNode, RefObject } from 'react'
import {
  createElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'
import { color, fontSize, layer, space } from '../../design/tokens'
import { CloseButton } from '../atoms/CloseButton'
import { capsLabel } from '../atoms/capsLabel'
import { paintFor } from '../entity'
import { useEntitySurface } from '../entity/entitySurfaceContext'
import { PEEK_POPUP_ATTRIBUTE } from '../entity/peekController'
import { DialogPartsContext, OverlayRootContext } from './dialogContext'
import { DialogClose, DialogDescription, DialogTitle } from './dialogParts'
import { TitledBox } from './TitledBox'

type ModalShellProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle?: string
  /**
   * sr-only accessibility description, read after the title; unset, none (the
   * title is said once, r6 F8).
   *
   * `null` means the children render a VISIBLE `DialogDescription` of their
   * own, so the popup is described by the text the reader actually sees rather
   * than by a hidden restatement of it — `ConfirmDialog`'s body does this.
   */
  description?: string | null
  /**
   * The (bare) children render a VISIBLE `DialogTitle` of their own, so the
   * popup is named by the heading the reader sees rather than by a hidden
   * restatement of it; `title` is then not rendered. The detail dialog's
   * band does this (`EntityDetailDialog`), as `ConfirmDialog` does with
   * `description={null}`.
   */
  ownTitle?: boolean
  /**
   * `'alertdialog'`: `role="alertdialog"`, and a backdrop click does NOT
   * dismiss it (Escape and the × still do), because a confirm has to be
   * answered rather than clicked past (the kit's `alert`). Reach for it
   * through `ConfirmDialog`, not directly.
   */
  role?: 'dialog' | 'alertdialog'
  /**
   * Band tone (ruleset §6): 'action' (pilot, the default) for constructive
   * flows, 'danger' (adversary rust) for destructive confirms.
   */
  tone?: 'action' | 'danger'
  /**
   * One of the three dialog widths (chrome K7), and nothing
   * else: `'narrow'` (28rem) for a confirm, a short prompt or a picker of one
   * thing; `'default'` (48rem) for the rest; `'page'` (72rem) for the detail
   * Page and the searcher that shows one. There is no class or style escape:
   * a per-dialog width is the drift this replaced.
   */
  width?: DialogWidth
  align?: 'center' | 'top'
  /** Element to focus when the dialog opens (defaults to the first
   *  tabbable — the header close button). Pass a ref for input-first dialogs
   *  like search. */
  initialFocus?: RefObject<HTMLElement | null>
  /**
   * Chromeless: skip the cut-out frame and its head and render `children` as the
   * entire modal body inside a NON-scrolling, fit-height popup. The child owns
   * its own frame + header + close control + any internal scroll (e.g. the
   * floating EntitySearcher). `title` is still used for the sr-only a11y label.
   * It stands from the top, never centred: its filters change its height, and
   * a centred popup would move its own head and search (chrome K17).
   */
  bare?: boolean
  /**
   * Portal into this element instead of the document body. The scrim and the
   * popup then cover the container rather than the viewport (it must be a
   * positioned box), and focus is trapped without locking page scroll —
   * a picker over a sheet that is itself an overlay (a sheet over Play),
   * which must stay inside it.
   */
  container?: RefObject<HTMLElement | null>
  /** Element to focus when the dialog closes (defaults to whatever held
   *  focus before it opened, the trigger). */
  finalFocus?: RefObject<HTMLElement | null>
  children?: ReactNode
}

/** The three dialog widths (chrome K7). */
const DIALOG_WIDTH = { narrow: '28rem', default: '48rem', page: '72rem' } as const
type DialogWidth = keyof typeof DIALOG_WIDTH

/** A contained modal fills its container: the scrim behind, the popup over it. */
const CONTAINED_BACKDROP = { position: 'absolute' } satisfies CSSProperties
const CONTAINED_POPUP = {
  position: 'absolute',
  inset: 0,
  zIndex: layer.overlay,
  width: 'auto',
  height: 'auto',
  maxWidth: 'none',
  maxHeight: 'none',
  outline: 'none',
} satisfies CSSProperties

/** The default popup: a fit-height box centred over the scrim (`::backdrop`, `.su-modal`). */
const POPUP = {
  position: 'fixed',
  inset: 0,
  height: 'fit-content',
  maxHeight: 'calc(100dvh - 4rem)',
  width: '100%',
  backgroundColor: 'transparent',
  outline: 'none',
} satisfies CSSProperties

/**
 * The kit's dialog (`st-dialog`), loaded as the first shell mounts (closed,
 * mostly, so it is there by the time one opens); a shell renders nothing
 * until it is defined, never a plain box in the page. A failed load is let
 * go, so the next shell to mount or open asks again.
 */
let loading: Promise<boolean> | undefined
function loadDialog(): Promise<boolean> {
  loading ??= import('@srdtown/ui/dialog').then(
    ({ StDialog }) => StDialog !== undefined,
    () => {
      loading = undefined
      return false
    }
  )
  return loading
}
const dialogDefined = (): boolean =>
  typeof customElements !== 'undefined' && customElements.get('st-dialog') !== undefined

/** An overlay a shell's own content opened in it: a press outside it closes that, not the shell. */
const OVERLAY_IN_DIALOG = `[role="menu"], [${PEEK_POPUP_ATTRIBUTE}]`

type StDialogLike = HTMLElement & {
  open?: boolean
  initialFocus?: HTMLElement | null | undefined
  returnFocus?: HTMLElement | null | undefined
  updateComplete?: Promise<unknown>
}

/**
 * The subtitle: a line of the paper under the cut-out, in the head's
 * condensed caps, muted, before the body (it says what the dialog acts on).
 */
const SUBTITLE = {
  margin: 0,
  padding: `${space[12]} ${space[20]} 0`,
  fontSize: fontSize.chip,
  lineHeight: 1.2,
  color: color.wkMuted,
} satisfies CSSProperties
const SUBTITLE_CAPS = capsLabel()

/**
 * The band's control slot is a frame (chrome K1): a band that prints paper
 * (the danger rust) declares an ink ground there, and the × reads it in CSS.
 * It draws no box of its own, so the × stays the chip group's last slot.
 */
const CONTROL_SLOT = { display: 'contents' } satisfies CSSProperties

export function ModalShell({
  open,
  onOpenChange,
  title,
  subtitle,
  description,
  ownTitle = false,
  role = 'dialog',
  tone,
  width = 'default',
  align = 'center',
  initialFocus,
  bare = false,
  container,
  finalFocus,
  children,
}: ModalShellProps) {
  // `tone` is the whole API: a union, never a raw class string compared by
  // value, so a token rename cannot silently change the behaviour.
  const surface = useEntitySurface()
  const paint = paintFor(tone === 'danger' ? 'status-bad' : 'pilot', {
    texture: surface.texture,
  })
  const titleId = useId()
  const descriptionId = useId()
  const host = useRef<StDialogLike | null>(null)
  // The host element as state too: the close listener follows it when React
  // makes a new one (a contained shell's container arriving).
  const [hostElement, setHostElement] = useState<StDialogLike | null>(null)
  const hostRef = useCallback((element: StDialogLike | null) => {
    host.current = element
    setHostElement(element)
  }, [])
  const [ready, setReady] = useState(dialogDefined)
  // A contained shell passes on the overlay root around it (a modal it sits in).
  const outerRoot = useContext(OverlayRootContext)
  // The open <dialog>, for overlays opened inside a modal one (`useOverlayRoot`).
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  const ask = useRef(onOpenChange)
  ask.current = onOpenChange

  // The kit reads where focus starts and goes back to as it opens and closes:
  // set before it can open (a layout effect runs before Lit's first update).
  useLayoutEffect(() => {
    const element = host.current
    if (element === null) return
    element.initialFocus = initialFocus?.current ?? undefined
    element.returnFocus = finalFocus?.current ?? undefined
  })

  // Asks as the shell mounts, and again as it opens: a load that failed (a
  // blip, a chunk a deploy removed) is retried when someone wants the dialog.
  useEffect(() => {
    if (ready || (open === false && loading !== undefined)) return
    let live = true
    void loadDialog().then((defined) => {
      if (live && defined) setReady(true)
    })
    return () => {
      live = false
    }
  }, [ready, open])

  // The kit asks to close it (Escape, a press on the backdrop or outside, a
  // dialog form); the owner says. An Escape something inside already handled
  // (`preventDefault`: an inline edit cancelling, a Peek, a menu) never asks.
  useEffect(() => {
    const element = hostElement
    if (element === null || !open) return
    // A press that closes a menu or Peek opened inside the dialog closes only
    // that, as it did when they shared Base UI's floating tree.
    let overlayWasOpen = false
    const pressing = () => {
      overlayWasOpen = element.querySelector(OVERLAY_IN_DIALOG) !== null
    }
    const closing = (event: Event) => {
      const reason = (event as CustomEvent<{ reason?: string }>).detail?.reason
      if (reason === 'backdrop' && overlayWasOpen) return
      ask.current(false)
      // A close the browser made and could not take back (Android's back
      // gesture) leaves the <dialog> shut; an owner that kept it open (a
      // confirm whose action runs) gets it shown again.
      setTimeout(() => {
        const shown = element.querySelector(':scope > dialog')
        if (!element.isConnected || !(shown instanceof HTMLDialogElement) || shown.open) return
        element.open = false
        void element.updateComplete?.then(() => {
          if (element.isConnected) element.open = true
        })
      }, 0)
    }
    document.addEventListener('pointerdown', pressing, true)
    element.addEventListener('st-close', closing)
    return () => {
      document.removeEventListener('pointerdown', pressing, true)
      element.removeEventListener('st-close', closing)
    }
  }, [open, hostElement])

  if (!open || !ready || typeof document === 'undefined') return null

  // Bare mode: a fit-height, non-scrolling popup — the child owns its frame and
  // any internal scroll. Default: a scrolling popup wrapping the Card.
  const popupStyle = {
    ...POPUP,
    ...(bare ? { overflow: 'hidden' } : { overflowY: 'auto', overscrollBehavior: 'contain' }),
    maxWidth: DIALOG_WIDTH[width],
    margin: align === 'center' && !bare ? 'auto' : `${space[32]} auto auto`,
  } satisfies CSSProperties

  // The kit's st-dialog drives SU's own <dialog> (`native`): a modal one in
  // the top layer (scroll locked, the page inert), or, `contained`, one over
  // its container that keeps focus in it without locking the page.
  return createPortal(
    createElement(
      'st-dialog',
      {
        ref: hostRef,
        native: true,
        open: true,
        alert: role === 'alertdialog' || undefined,
        contained: container ? true : undefined,
      },
      container ? <div className="su-backdrop" style={CONTAINED_BACKDROP} /> : null,
      // Rendered open, so it is there (and readable) at once: the kit makes it
      // modal in its first update, a microtask later, before anything paints.
      <dialog
        ref={setDialog}
        open
        className="su-modal"
        // Said out loud, though a <dialog> is one already: the site's styles,
        // print sheet and checks find an open dialog by its role.
        role={role}
        aria-labelledby={titleId}
        aria-describedby={description === undefined ? undefined : descriptionId}
        style={container ? CONTAINED_POPUP : popupStyle}
      >
        <DialogPartsContext value={{ titleId, descriptionId, close: () => ask.current(false) }}>
          <OverlayRootContext value={container ? outerRoot : dialog}>
            {/* The title is said once (r6 F8): the cut-out's visible heading
                  names the popup; only a bare one, which draws its own frame, names
                  it with a hidden one. A description is read only when it says more. */}
            {bare && !ownTitle && <DialogTitle className="su-sr-only">{title}</DialogTitle>}
            {typeof description === 'string' && (
              <DialogDescription className="su-sr-only">{description}</DialogDescription>
            )}

            {bare ? (
              children
            ) : (
              // The cut-out head every titled container wears (`TitledBox`): the band in
              // the dialog's tone, the title on a square paper tab notched into its
              // foot, the × on the band.
              <TitledBox
                title={title}
                {...(ownTitle ? {} : { titleAs: DialogTitle })}
                paint={paint}
                className="su-modal-panel"
                body="flush"
                controls={
                  <span
                    data-ground={paint.color === 'var(--color-paper)' ? 'ink' : undefined}
                    style={CONTROL_SLOT}
                  >
                    <DialogClose render={<CloseButton />} />
                  </span>
                }
              >
                {subtitle && (
                  <p className={SUBTITLE_CAPS} style={SUBTITLE}>
                    {subtitle}
                  </p>
                )}
                {children}
              </TitledBox>
            )}
          </OverlayRootContext>
        </DialogPartsContext>
      </dialog>
    ),
    container?.current ?? document.body
  )
}
