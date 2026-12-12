/**
 * The app's toast call, on the kit's toaster (`srdtown/ui`'s `st-toaster`),
 * held to one rule (chrome K5; r5 C3, r7 A4). One toast stands at a time: a
 * newer one replaces the older instead of stacking behind it (Ctrl+Z and the
 * Change Log still reach what an older Undo did). One with an action stays
 * `ACTION_TOAST_MS`, with a close of its own; every toast holds while the
 * pointer or the focus is on it (the kit's).
 *
 * The call reads as it always has (`toast.success(message, { id, action })`);
 * it posts to the document's one toaster, which the first toast puts in the
 * body, unless a `ToasterMount` has already put it in as it mounted. This module
 * only imports the kit's toaster when it makes one, so an island that merely
 * imports it ships nothing of the kit.
 */
import type { StToaster, ToastAction, ToasterPosition, ToastTone } from 'srdtown/ui/toaster'
import { TOASTER_ICONS } from './toastIcons'

/** How long a toast with an action stays. */
export const ACTION_TOAST_MS = 20_000

/** How many toasts stand at once (r7 A4): the newest (a roll's line may stand beside a pending Undo). */
export const MOST_ACTION_TOASTS = 1

/** How long a toast stays, when its caller does not say. */
const TOAST_MS = 4000

/** A toast's kind: its icon and its status colour. */
export type ToastType = 'default' | 'success' | 'error' | 'info' | 'warning'

export type ToastId = string | number

/** What a caller may say about a toast. */
export type ToastOptions = {
  /** Shown again under an id, it replaces that toast in place. */
  id?: ToastId
  description?: string
  /** Milliseconds; `Infinity` keeps it until closed. */
  duration?: number
  action?: ToastAction
  /** A quieter second answer before the action. */
  cancel?: ToastAction
  closeButton?: boolean
  onDismiss?: (toast: ToastLine) => void
  onAutoClose?: (toast: ToastLine) => void
  /**
   * Leaves a toast with an action standing beside it, where the rest are
   * replaced: a roll's line must not take away an Undo still pending (whose
   * dismissal would commit it).
   */
  besideActions?: boolean
}

/** A toast that is showing, as `getToasts` reads it back. */
export type ToastLine = {
  id: ToastId
  title: string
  type: ToastType
  description?: string
  action?: ToastAction
  cancel?: ToastAction
  /** How long it stays, in ms (`Infinity`: until closed). */
  duration: number
  /** Whether it carries a close of its own. */
  closeButton: boolean
}

const TONE = {
  default: 'info',
  info: 'info',
  success: 'success',
  error: 'danger',
  warning: 'warning',
} as const satisfies Record<ToastType, ToastTone>

let serial = 0

/** A live region that arrives holding its message is often not read out: a new one waits this long. */
let settleMs = 100

/**
 * The tests' seam (`test/happydom.ts`): how long a new region waits. At 0,
 * with the kit's toaster already loaded, a post goes in at once.
 */
export function settleToasts(ms: number): void {
  settleMs = ms
}

/** Where the toasts stand (`KitToaster` says; bottom right until it does). */
let place: ToasterPosition = 'bottom-right'

/** A toaster just made: posts wait for the kit's element to load and the new region to settle. */
let settling: Promise<void> | undefined

/** The document's one toaster: the one in the page, or one put in the body now. */
export function documentToaster(doc: Document = document): StToaster {
  const drawn = doc.querySelector<StToaster>('st-toaster')
  if (drawn !== null) return drawn
  const made = doc.createElement('st-toaster') as StToaster
  made.setAttribute('native', '')
  // Set before the element loads, these are kept and read when it upgrades.
  made.icons = TOASTER_ICONS
  made.position = place
  doc.body.append(made)
  if (settleMs > 0 || customElements.get('st-toaster') === undefined) load(made)
  return made
}

/**
 * Loads the kit's toaster for `made`, then lets the new region settle. If the
 * load fails (a chunk gone after a deploy, offline), `made` goes, so the next
 * post makes a toaster and tries again; the posts waiting on this one are dropped.
 */
function load(made: StToaster): Promise<void> {
  const mine: Promise<void> = import('srdtown/ui/toaster')
    .then(
      () => new Promise<void>((done) => setTimeout(done, settleMs)),
      () => {
        made.remove()
      }
    )
    .finally(() => {
      if (settling === mine) settling = undefined
    })
  settling = mine
  return mine
}

/** Says where the toasts stand, now and for a toaster made later. */
export function placeToasts(position: ToasterPosition): void {
  place = position
  const drawn = document.querySelector<StToaster>('st-toaster')
  if (drawn !== null) drawn.position = position
}

/** Runs `use` on the document's toaster, once it can take a post (in call order). */
function withToaster(use: (toaster: StToaster) => void): void {
  const toaster = documentToaster()
  const ready = loadedToaster()
  if (settling === undefined && ready !== undefined) {
    use(ready)
    return
  }
  void (settling ?? load(toaster)).then(() => {
    const loaded = loadedToaster()
    if (loaded !== undefined) use(loaded)
  })
}

/** The toaster, if one is drawn and loaded. */
function loadedToaster(): StToaster | undefined {
  const drawn = document.querySelector<StToaster>('st-toaster')
  return drawn !== null && typeof drawn.list === 'function' ? drawn : undefined
}

/** What each showing toast was posted as, by id. */
type Posted = { type: ToastType; duration: number; closeButton: boolean }
const posted = new Map<ToastId, Posted>()

function lineOf(record: ReturnType<StToaster['list']>[number]): ToastLine {
  const { type, duration, closeButton } = posted.get(record.id) ?? {
    type: 'default',
    duration: TOAST_MS,
    closeButton: false,
  }
  return {
    id: record.id,
    title: record.message,
    type,
    duration,
    closeButton,
    ...(record.description === undefined ? {} : { description: record.description }),
    ...(record.action === undefined ? {} : { action: record.action }),
    ...(record.cancel === undefined ? {} : { cancel: record.cancel }),
  }
}

function say(type: ToastType) {
  return (message: string | Node, options: ToastOptions = {}): ToastId => {
    serial += 1
    const id = options.id ?? `toast:${serial}`
    const acts = options.action !== undefined
    const duration = acts ? ACTION_TOAST_MS : (options.duration ?? TOAST_MS)
    // A long one carries a close (Sonner's swipe is gone), as does one with an action.
    const closeButton = acts || options.closeButton === true || duration >= ACTION_TOAST_MS
    withToaster((toaster) => {
      // One shown again under its id keeps its place, and is replaced in place.
      for (const old of toaster.list()) {
        if (old.id === id || (options.besideActions === true && old.action !== undefined)) continue
        toaster.dismiss(old.id)
      }
      posted.set(id, { type, duration, closeButton })
      toaster.post(message, {
        id,
        tone: TONE[type],
        icon: type !== 'default',
        duration: Number.isFinite(duration) ? duration : 0,
        closable: closeButton,
        // An empty second line is none (as Sonner had it).
        ...(options.description ? { description: options.description } : {}),
        ...(options.action === undefined ? {} : { action: options.action }),
        ...(options.cancel === undefined ? {} : { cancel: options.cancel }),
        onDismiss: (record) => {
          const line = lineOf(record)
          if (toaster.list().every((each) => each.id !== id)) posted.delete(id)
          options.onDismiss?.(line)
        },
        ...(options.onAutoClose === undefined
          ? {}
          : { onAutoClose: (record) => options.onAutoClose?.(lineOf(record)) }),
      })
    })
    return id
  }
}

type Say = (message: string | Node, options?: ToastOptions) => ToastId

export const toast: Say & {
  success: Say
  info: Say
  warning: Say
  error: Say
  message: Say
  /** Takes away the toast under `id`, or every toast. */
  dismiss: (id?: ToastId) => void
  /** The toasts showing, oldest first. */
  getToasts: () => ToastLine[]
} = Object.assign(say('default'), {
  success: say('success'),
  info: say('info'),
  warning: say('warning'),
  error: say('error'),
  message: say('default'),
  dismiss: (id?: ToastId) => {
    if (document.querySelector('st-toaster') === null) return
    // After any post still waiting on a new toaster, so it is taken away too.
    withToaster((toaster) => toaster.dismiss(id))
  },
  getToasts: () => (loadedToaster()?.list() ?? []).map(lineOf),
})
