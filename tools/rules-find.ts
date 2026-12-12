/**
 * Rules lookup — `bun run rules:find <term>`. Searches the rules extract and
 * prints one line per hit, `Book p.N: …snippet…`, the page taken from the
 * extract's `<!-- page N -->` markers.
 *
 * It replaces grepping the extract by hand: `grep -C3 'Heat Cap'` returns
 * 40 KB, a line wrap hides a hit ("Heat\nCapacity": 11–19% of hits in an
 * audit), and every hit needs a second grep for its page marker. Each page is
 * searched by `@srdtown/rules` (the SRD.town kit), with typography folded and
 * wraps joined, so a term matches across a line break and a hyphenated line end.
 *
 *   bun run rules:find heat cap           the 2.0a books (Core Book, expansions)
 *                                         and Leyline's errata
 *   bun run rules:find heat cap --all     every extracted text, every edition
 *   bun run rules:find heat cap --raw     the content-stream layer, for a
 *                                         snippet that reads scrambled: the
 *                                         default layer interleaves columns
 *   bun run rules:find heat cap --limit=0 every hit (default: the first 40)
 *
 * Matching is case-insensitive and by prefix ("Heat Cap" finds "Heat
 * Capacity"). Where the extract lives: `findExtractDir` in `rulesExtract.ts`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { SearchText } from '@srdtown/rules'
import {
  formatHit,
  joinWraps,
  findHits as kitFindHits,
  snippets,
  termPattern,
} from '@srdtown/rules'
import { BOOK_SPECS, pickLatest } from 'gates/lib/rulesBooks'
import { findExtractDir, LAYER_DIR } from './rulesExtract'

// The matching is the SRD.town kit's: a page's text on one line (typography
// folded, wraps joined), the term anchored at a word start and matched by
// prefix, one snippet per cluster of hits. Salvage Union brings which texts to
// search, what each is cited as, and the raw layer's fallback.
export { joinWraps, snippets, termPattern }

const DEFAULT_LIMIT = 40

export type Source = { label: string; file: string }

/** Leyline's changelog of corrections; it amends the books, so it is searched by default. */
const ERRATA = /errata/i

/**
 * The extract files to search, each with the label its hits cite. Default:
 * each book whose latest edition is 2.0a, labelled by book, then the errata.
 * `all`: every extracted text, labelled by file name.
 */
export function sources(files: string[], all: boolean): Source[] {
  if (all) return files.map((f) => ({ label: f.replace(/\.txt$/, ''), file: f }))
  const picked = pickLatest(files)
  return [
    ...BOOK_SPECS.flatMap((spec) =>
      (picked.get(spec) ?? [])
        .filter((f) => /\b2\.0a\b/.test(f))
        .map((file) => ({ label: spec.id, file }))
    ),
    ...files.filter((f) => ERRATA.test(f)).map((file) => ({ label: 'Errata', file })),
  ]
}

/**
 * A word split by a hyphen across a blank line (a column or frame break),
 * rejoined before the kit reads the text, which joins a wrap only across one
 * line end: "compen-\n\nsates" is "compensates", "Mech-\n\nTech" is
 * "Mech-Tech". A page marker is never pulled in.
 */
export function joinBrokenHyphens(text: string): string {
  return text
    .replace(/([a-z])-[ \t]*\n\s*\n\s*([a-z])/g, '$1$2')
    .replace(/(\S)-[ \t]*\n\s*\n\s*(?!<!-- page)(?=\S)/g, '$1-')
}

/** Every hit in `searched`, as `Book p.N: …snippet…` lines in book and page order. */
export function findHits(
  dir: string,
  searched: Source[],
  term: string,
  layer: 'flow' | 'raw' = 'flow'
): string[] {
  const texts: SearchText[] = searched.map(({ label, file }) => {
    // a text with no PDF behind it (the errata) has no raw layer
    const layered = join(dir, LAYER_DIR[layer], file)
    const text = readFileSync(existsSync(layered) ? layered : join(dir, file), 'utf8')
    return { label, text: joinBrokenHyphens(text) }
  })
  // Text before a file's first page marker is no page a reader can cite.
  return kitFindHits(texts, term)
    .filter((hit) => hit.page > 0)
    .map(formatHit)
}

/**
 * The command: `args` as after the script, `findDir` where the extract is.
 * Prints the hits and a summary; a bad argument or a missing extract prints
 * why and sets a failing exit code.
 */
export function main(
  args: readonly string[] = process.argv.slice(2),
  findDir: () => string | undefined = findExtractDir
): void {
  const flags = args.filter((a) => a.startsWith('--'))
  const term = args.filter((a) => !a.startsWith('--')).join(' ')
  const all = flags.includes('--all')
  const layer = flags.includes('--raw') ? 'raw' : 'flow'
  const limitFlag = flags.find((f) => f.startsWith('--limit='))
  const limit = limitFlag ? Number(limitFlag.slice('--limit='.length)) : DEFAULT_LIMIT
  const unknown = flags.filter((f) => !['--all', '--raw'].includes(f) && !f.startsWith('--limit='))
  if (!joinWraps(term) || unknown.length || !Number.isInteger(limit) || limit < 0) {
    console.error('Usage: bun run rules:find <term> [--all] [--raw] [--limit=N]')
    process.exitCode = 1
    return
  }

  const dir = findDir()
  if (!dir) {
    console.error(
      'No rules extract. Locally: `bun run rules:extract` (needs the PDFs in rules/). Cloud: attach su-rules as a second repo.'
    )
    process.exitCode = 1
    return
  }
  const searched = sources(
    readdirSync(dir).filter((f) => f.endsWith('.txt')),
    all
  )
  const lines = findHits(dir, searched, term, layer)
  const shown = limit === 0 ? lines : lines.slice(0, limit)
  for (const l of shown) console.log(l)
  const legend = all
    ? `${searched.length} texts`
    : searched.map((s) => `${s.label} = ${s.file.replace(/\.txt$/, '')}`).join('; ')
  console.log(
    `\n${lines.length} hit${lines.length === 1 ? '' : 's'} for "${term}" in ${legend} (${layer} layer, ${dir}).` +
      (shown.length < lines.length ? ` Showing ${shown.length}: --limit=0 prints all.` : '') +
      (all ? '' : ' --all searches every edition.')
  )
}

if (import.meta.main) main()
