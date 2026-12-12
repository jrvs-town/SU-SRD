/**
 * stamps — fills in the footer stamps' shadow roots on a reference page, those
 * of the /bot page's `st-discord-reply` pictures (`reference/DiscordReply.tsx`),
 * and those of every citation line (`st-citation`, `atoms/CiteLine.tsx`).
 *
 * The site `Footer` draws the JRVS.works stamp (`srdtown/ui`) and Rolls by
 * RANDSUM (`@randsum/ui`) as their React wrappers, which render each element's
 * bare tag. A reference page loads no script for its footer, so this writes
 * each tag's shadow root into the page (Declarative Shadow DOM, the kits' own
 * server rendering): the stamps show, and link, with no script at all. The app
 * renders them in the browser instead, where its bundle defines the elements.
 */

import { renderToString as renderRandsum } from '@randsum/ui/ssr'
import { renderToString as renderSrdTown } from 'srdtown/ui/ssr'

/**
 * A kit tag as React renders it: the element, its attributes, nothing inside.
 * The stamps, and the /bot page's pictures of the bot's replies.
 */
const STAMP = /<(st-jrvs-works-stamp|randsum-rolls-by|st-discord-reply)(?:\s[^>]*)?><\/\1>/g

/**
 * Lit's hydration markers. Nothing hydrates these copies (a reference page
 * never defines the elements), so they are bytes on every page for nothing.
 */
const LIT_MARKERS = /<!--\/?lit-[^>]*-->|<\?lit\$\d+\$>/g

/**
 * A citation line as React renders it: the element, its attributes, and the
 * site's own printings and separators inside (never another `st-citation`).
 */
const CITATION = /<st-citation(\s[^>]*)?>((?:(?!<\/?st-citation[\s>])[\s\S])*)<\/st-citation>/g

/** One render per distinct tag: every page's footer draws the same two. */
const rendered = new Map<string, Promise<string>>()

function render(tag: string, markup: string): Promise<string> {
  const cached = rendered.get(markup)
  if (cached) return cached
  const html = (tag === 'randsum-rolls-by' ? renderRandsum(markup) : renderSrdTown(markup)).then(
    (out) => {
      // A tag the kit did not render would ship an empty box: refuse the build.
      if (!out.includes('<template shadowroot')) {
        throw new Error(`[build] ${tag} rendered no shadow root`)
      }
      return out.replace(LIT_MARKERS, '')
    }
  )
  rendered.set(markup, html)
  return html
}

/** `body` with each match of `pattern` replaced by what `fill` makes of it. */
async function replaceAll(
  body: string,
  pattern: RegExp,
  fill: (match: RegExpExecArray) => Promise<string>
): Promise<string> {
  const matches = [...body.matchAll(pattern)]
  if (matches.length === 0) return body
  const html = await Promise.all(matches.map(fill))
  let out = ''
  let last = 0
  matches.forEach((match, i) => {
    out += body.slice(last, match.index) + html[i]
    last = match.index + match[0].length
  })
  return out + body.slice(last)
}

/**
 * A citation line with its shadow root: the kit renders the bare element
 * (its separators and a slot per printing), and the site's own children
 * follow the shadow root, so the printings fill their slots.
 */
async function renderCitation([
  ,
  attributes = '',
  children = '',
]: RegExpExecArray): Promise<string> {
  const empty = `<st-citation${attributes}></st-citation>`
  const html = await render('st-citation', empty)
  const close = html.lastIndexOf('</st-citation>')
  return html.slice(0, close) + children + html.slice(close)
}

/** `body` with every stamp's tag, and every citation line, server-rendered. */
export async function renderStamps(body: string): Promise<string> {
  const stamped = await replaceAll(body, STAMP, ([markup, tag = '']) => render(tag, markup))
  return replaceAll(stamped, CITATION, renderCitation)
}
