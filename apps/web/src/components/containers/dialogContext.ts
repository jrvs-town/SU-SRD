import { createContext, useContext } from 'react'

/**
 * What a `ModalShell` gives the parts that name, describe and close it
 * (`dialogParts.tsx`): its <dialog>'s `aria-labelledby` and
 * `aria-describedby` point at these ids.
 */
export type DialogParts = {
  titleId: string
  descriptionId: string
  /** Asks the shell's owner to close it (`onOpenChange(false)`). */
  close: () => void
}

export const DialogPartsContext = createContext<DialogParts | null>(null)

export function useDialogParts(): DialogParts | null {
  return useContext(DialogPartsContext)
}

/**
 * The open modal <dialog> (a `ModalShell` that is not `contained`), or null.
 * A page is inert under a modal dialog, and the dialog stands in the top
 * layer over it: an overlay opened from inside one (a menu, a Peek) portals
 * into it, not into the body, or it would show under the dialog and take no
 * pointer.
 */
export const OverlayRootContext = createContext<HTMLElement | null>(null)

/** Where an overlay opened here portals: the open modal dialog around it, else the body (undefined). */
export function useOverlayRoot(): HTMLElement | undefined {
  return useContext(OverlayRootContext) ?? undefined
}

/**
 * The open modal dialog `node` stands in, if any: where an overlay anchored
 * to it portals (else the body). For an overlay outside the dialog's React
 * tree (the page's one Peek), read off the page.
 */
export function overlayRootOf(node: Element): HTMLElement | undefined {
  const dialog = node.closest('dialog')
  if (dialog === null || !dialog.open) return undefined
  try {
    return dialog.matches(':modal') ? dialog : undefined
  } catch {
    // An engine with no `:modal` (a test DOM): a kit-driven one is modal unless contained.
    return dialog.closest('st-dialog[contained]') === null ? dialog : undefined
  }
}
