import type { CSSProperties } from 'react'
import { createElement, Fragment, useEffect } from 'react'
import { CITE_SEPARATOR } from 'salvageunion-reference'
import { weight } from '../../design/tokens'
import { InlineRef } from './InlineRef'

const SEPARATOR = { fontWeight: weight.bold } satisfies CSSProperties

/**
 * A linked printing is one box: the line breaks between printings, at a
 * `//`, never inside one, so a wrapped link is no two pieces whose middle
 * is a neighbour's text (a press on it lands on the link, K14).
 */
const PRINTING = { display: 'inline-block' } satisfies CSSProperties

/** A printing without a page wraps as the text it always was. */
const PLAIN = { display: 'inline' } satisfies CSSProperties

/**
 * A foot's citation line (`citeLine`), each `//` between two printings in
 * bold so the books read apart (ruleset Source 2): `srdtown/ui`'s
 * `st-citation` as a line of printings. The printings are this site's own
 * children (a link routes as the site's do), one per `printing-N` slot; the
 * element sets the bold `//` between them. The site's own `//` spans stay as
 * unslotted children: they draw the line before the element's script arrives
 * (a reference page server-renders its shadow root instead, `astro/lib/stamps.ts`),
 * and keep `textContent` the line it was; a screen reader and a copy read
 * the kit's separators in their place, so they get the same line too. A
 * printing with an `hrefs` entry links to its book's page (Source 3).
 */
export function CiteLine({
  text,
  hrefs = [],
}: {
  text: string
  /** Each printing's book page, by position; absent, that printing is plain text. */
  hrefs?: readonly (string | undefined)[]
}) {
  useEffect(() => {
    // The class is used, so no bundler drops the module that defines it.
    import('srdtown/ui/citation').then(({ StCitation }) => StCitation).catch(() => undefined)
  }, [])

  const parts = text.split(CITE_SEPARATOR)
  const separator = CITE_SEPARATOR.trim()
  return createElement(
    'st-citation',
    { printings: parts.length, separator },
    parts.map((part, i) => {
      const href = hrefs[i]
      const slot = `printing-${i + 1}`
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static split of one line
        <Fragment key={i}>
          {i > 0 && (
            <>
              {' '}
              <span style={SEPARATOR}>{separator}</span>{' '}
            </>
          )}
          {href ? (
            <InlineRef href={href} slot={slot} style={PRINTING}>
              {part}
            </InlineRef>
          ) : (
            <span slot={slot} style={PLAIN}>
              {part}
            </span>
          )}
        </Fragment>
      )
    })
  )
}
