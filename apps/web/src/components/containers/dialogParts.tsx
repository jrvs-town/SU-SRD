import type { HTMLAttributes, MouseEvent, ReactElement, ReactNode } from 'react'
import { cloneElement } from 'react'
import { useDialogParts } from './dialogContext'

/**
 * The parts a `ModalShell`'s contents use to name, describe and close it
 * (`dialogContext.ts` carries the ids and the close).
 */

type Tag = 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'div' | 'span'

/** The dialog's name: a heading (h2) carrying the id the shell's `aria-labelledby` reads. */
export function DialogTitle({
  as: Element = 'h2',
  ...props
}: HTMLAttributes<HTMLElement> & { as?: Tag }): ReactElement {
  const parts = useDialogParts()
  return <Element {...props} id={parts?.titleId ?? props.id} />
}

/** The dialog's description (a p, or `as`), carrying the id the shell's `aria-describedby` reads. */
export function DialogDescription({
  as: Element = 'p',
  ...props
}: HTMLAttributes<HTMLElement> & { as?: Tag; children?: ReactNode }): ReactElement {
  const parts = useDialogParts()
  return <Element {...props} id={parts?.descriptionId ?? props.id} />
}

/** Closes the shell around it: `render` is the button, which gets the click. */
export function DialogClose({
  render,
}: {
  render: ReactElement<{ onClick?: (event: MouseEvent<HTMLElement>) => void; type?: string }>
}): ReactElement {
  const parts = useDialogParts()
  return cloneElement(render, {
    type: 'button',
    onClick: (event: MouseEvent<HTMLElement>) => {
      render.props.onClick?.(event)
      parts?.close()
    },
  })
}
