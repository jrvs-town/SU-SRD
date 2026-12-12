/**
 * Loads the kit's dialog (`st-dialog`) once, for every `ModalShell`. A failed
 * load (a blip, a chunk a deploy removed) is let go, so the next shell to
 * mount or open asks again.
 */
export type DialogLoader = {
  /** Resolves true once the element is defined, false when the load failed. */
  load: () => Promise<boolean>
  /** Whether a load is under way or done (a failed one is not). */
  asked: () => boolean
}

export function dialogLoader(importDialog: () => Promise<{ StDialog?: unknown }>): DialogLoader {
  let loading: Promise<boolean> | undefined
  return {
    load: () => {
      loading ??= importDialog().then(
        ({ StDialog }) => StDialog !== undefined,
        () => {
          loading = undefined
          return false
        }
      )
      return loading
    },
    asked: () => loading !== undefined,
  }
}

export const kitDialog: DialogLoader = dialogLoader(() => import('@srdtown/ui/dialog'))

export const dialogDefined = (): boolean =>
  typeof customElements !== 'undefined' && customElements.get('st-dialog') !== undefined
