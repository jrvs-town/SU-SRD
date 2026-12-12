import type { CSSProperties, ReactNode, RefObject } from 'react'
import { useRef, useState } from 'react'
import { color, font, fontSize, space } from '../../design/tokens'
import { containersCopy } from '../../messages/components-containers'
import { Button } from '../atoms/Button'
import { FieldError } from '../atoms/FieldError'
import { DialogActions } from './DialogActions'
import { DialogDescription } from './dialogParts'
import { ModalShell } from './ModalShell'

/**
 * ConfirmDialog — the one "are you sure?" between a player and an action they
 * cannot take back.
 *
 * Every confirm is built from the same three parts — a `ModalShell`, a muted
 * paragraph, a ghost Cancel beside the rust confirm — and the parts that are
 * easy to get wrong are decided here, once: whether the buttons lock while the
 * work runs, whether a failure keeps the dialog open, where focus starts, and
 * whether a screen reader is told it is being asked something.
 *
 * - **An alert dialog.** `role="alertdialog"`, labelled by the title and
 *   described by the visible body, so the question is announced with its
 *   consequences. A backdrop click does not dismiss it; Escape and the header
 *   × cancel.
 * - **Focus starts on Cancel for `danger`**, so a stray Enter cancels instead
 *   of destroying. A constructive (`default`) confirm starts on the confirm
 *   button: there, Enter doing the thing is the point.
 * - **`onConfirm` may return a promise.** While it runs both buttons are
 *   disabled, the confirm shows `pendingLabel`, and nothing closes the dialog
 *   — closing mid-flight would read as done, or as cancelled, when it is
 *   neither yet. It closes itself (through `onOpenChange(false)`) once the
 *   promise resolves.
 * - **A failure stays on the dialog.** If `onConfirm` rejects, `describeError`
 *   turns the error into a line shown above the buttons and the dialog stays
 *   open, so the reader can retry or cancel knowing nothing happened. The
 *   default is a generic sentence and never the raw message: an error's
 *   `message` is written for a developer, and some (a redacted server error)
 *   are not fit to show at all. A caller with better words passes them.
 *
 * Styling is tokens in style objects (ADR-046): nothing here
 * has a stateful variant, and the buttons bring their own `.su-btn` classes.
 */

type ConfirmDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The question, naming what it acts on: "Delete Mira Cole?". */
  title: string
  /**
   * What will happen, and whether it can be undone. Rendered visibly and used
   * as the dialog's accessible description, so say it here rather than in an
   * sr-only restatement.
   */
  body: ReactNode
  /** The verb on the confirm button: "Delete", "Pick up". */
  confirmLabel: string
  /** The confirm button's label while `onConfirm` is in flight. */
  pendingLabel?: string
  cancelLabel?: string
  /**
   * `danger` for destructive confirms — the danger header, focus on Cancel.
   * `default` for constructive ones — pilot-blue header, focus on the
   * confirm. The confirm button is rust either way: no state colour fills a
   * button (ruleset §3.1).
   */
  tone?: 'danger' | 'default'
  /** The action. A returned promise holds the dialog in its pending state. */
  onConfirm: () => void | Promise<void>
  /**
   * A second way to say yes ("Pilot only" beside "Copy both"): a ghost button
   * between Cancel and the confirm, run and awaited as the confirm is.
   */
  alternate?: { label: string; onConfirm: () => void | Promise<void> }
  /** Turn a rejection from `onConfirm` into the line the reader sees. */
  describeError?: (error: unknown) => ReactNode
  /**
   * Where focus starts instead: the one field a dialog exists to fill (a
   * name), so typing lands in it. Never for a `danger` confirm.
   */
  initialFocus?: RefObject<HTMLElement | null>
}

const GENERIC_FAILURE = containersCopy('thatDidNotWork')

const panelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: space[16],
  padding: space[20],
  backgroundColor: color.paper,
} satisfies CSSProperties

// The body's paragraphs sit on the panel's own 16px rhythm, which is the gap
// every hand-rolled confirm put between its paragraphs and its buttons.
const bodyStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: space[16],
  margin: 0,
  fontFamily: font.body,
  fontSize: fontSize.body,
  // `text-sm`'s paired line height. The hand-rolled confirms this replaces
  // got it from the utility; an inline font-size carries none of its own.
  lineHeight: '20px',
  color: color.wkMuted,
} satisfies CSSProperties

/** The one-line fields whose Enter confirms: typed text, never a tick or a choice. */
const TYPED = new Set(['text', 'search', 'number', 'date', 'email', 'url'])

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  pendingLabel = 'Working…',
  cancelLabel = 'Cancel',
  tone = 'default',
  onConfirm,
  alternate,
  describeError = () => GENERIC_FAILURE,
  initialFocus,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ReactNode>(null)
  const [wasOpen, setWasOpen] = useState(open)
  // A second click can land before the disabled state renders; this is the
  // guard that does not wait for a render.
  const inFlight = useRef(false)
  const cancelRef = useRef<HTMLButtonElement | null>(null)
  const confirmRef = useRef<HTMLButtonElement | null>(null)

  // Every opening starts clean: an error from the last attempt is about that
  // attempt. Adjusted during render rather than in an effect, so the stale
  // line never paints for a frame first.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setError(null)
  }

  const danger = tone === 'danger'

  function handleOpenChange(next: boolean) {
    if (!next && inFlight.current) return
    onOpenChange(next)
  }

  async function handleConfirm(run: () => void | Promise<void> = onConfirm) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError(null)
    try {
      await run()
    } catch (err) {
      // Explained, not dropped: the reason goes on the dialog, which stays
      // open so the reader can see that nothing happened.
      setError(describeError(err))
      return
    } finally {
      inFlight.current = false
      setPending(false)
    }
    onOpenChange(false)
  }

  return (
    <ModalShell
      role="alertdialog"
      width="narrow"
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={null}
      tone={danger ? 'danger' : 'action'}
      initialFocus={danger ? cancelRef : (initialFocus ?? confirmRef)}
    >
      <div style={panelStyle} aria-busy={pending || undefined}>
        <DialogDescription
          as="div"
          style={bodyStyle}
          // Enter in a one-line field is the dialog's yes, as in any form
          // (MD2-20); a danger confirm is never one keypress away.
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || danger || event.defaultPrevented) return
            if (!(event.target instanceof HTMLInputElement) || !TYPED.has(event.target.type)) return
            event.preventDefault()
            void handleConfirm()
          }}
        >
          {body}
        </DialogDescription>
        <FieldError>{error}</FieldError>
        <DialogActions>
          <Button
            ref={cancelRef}
            variant="ghost"
            size="compact"
            disabled={pending}
            onClick={() => handleOpenChange(false)}
          >
            {cancelLabel}
          </Button>
          {alternate && (
            <Button
              variant="ghost"
              size="compact"
              disabled={pending}
              onClick={() => void handleConfirm(alternate.onConfirm)}
            >
              {alternate.label}
            </Button>
          )}
          <Button
            ref={confirmRef}
            variant="primary"
            size="compact"
            disabled={pending}
            onClick={() => void handleConfirm()}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </DialogActions>
      </div>
    </ModalShell>
  )
}
