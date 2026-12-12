/**
 * Holds the dataset's prose to `packages/salvageunion-reference/fidelity.lock.json`.
 *
 * The package rule is that descriptions and effects are copied verbatim from
 * the books, and nothing enforced it: a 2026-10 audit found prose paraphrased,
 * clauses dropped and text cited to the wrong book, all of it invisible to
 * every gate. The books cannot reach CI — they are gitignored, copyright-
 * bearing PDFs — so the comparison itself runs locally
 * (`check-rules-fidelity.ts`) and records its verdict for every string in the
 * lock, as a hash of the data's text, a stamp and a verdict code. No book text.
 *
 * The numbers are held the same way: every stat block (`gates/lib/statFidelity.ts`
 * — a chassis' stats, a pattern's parts, a System's Tech Level, an action's
 * stat line) has an entry keyed `…@stat`, hashed over the fields as the book
 * prints them.
 *
 * This gate needs no book; it is the kit's lock gate (`runLockGate` in
 * `srdtown/rules/fidelity`) over SU's strings and stat blocks. It fails when:
 *
 *   - a prose string or stat block has no lock entry, or its entry was for different text:
 *     the edit has not been checked against the book. Run
 *     `bun tools/check-rules-fidelity.ts --update` where the extract exists
 *     and commit the lock;
 *   - an entry names a string that no longer exists (`--prune` drops these,
 *     with no book needed: removing a string verifies nothing);
 *   - an entry does not parse — the narrow format is what keeps book text out,
 *     and an entry without its 12-hex stamp is one the books never produced.
 *
 * A recorded drift verdict passes, so it can be scheduled; what the gate
 * refuses is prose nobody has compared, and more of it than before: the
 * `deviation`, `unverified` and `unverified-source` counts ratchet against
 * `tools/baselines/fidelity.json`, so a paraphrase recorded as `deviation`
 * fails rather than landing quietly. A count only falls (`--update-baseline`);
 * a rise needs `--allow-increase` and the reason in the PR.
 *
 * A stamp hashes the verdict with the book passage it was reached on
 * (`fidelityStamp`), so only the books can check its value: a hand-written
 * `verbatim` line with a made-up stamp passes here and fails
 * `bun tools/check-rules-fidelity.ts --verify` (the `rules-fidelity-books`
 * check, wherever the extract or the su-rules checkout is present).
 *
 * Run:  bun tools/check-fidelity-lock.ts [--prune | --update-baseline [--allow-increase]]
 */

import { join } from 'node:path'
import { collectProse, LOCK_COMMENT, LOCK_PATH } from 'gates/lib/proseFidelity'
import { assertScanFloor } from 'gates/lib/scanFloor'
import { collectStats } from 'gates/lib/statFidelity'
import { PROSE_RULES } from 'salvageunion-reference/proseDeviations'
import type { LockItem } from 'srdtown/rules/fidelity'
import { runLockGate } from 'srdtown/rules/fidelity'

const BASELINE_PATH = join(import.meta.dir, 'baselines', 'fidelity.json')

/** ~65% of the 5,359 strings the dataset held when this gate was written. */
const PROSE_FLOOR = 3500
/** ~65% of the 939 stat blocks the dataset held when stats joined the lock. */
const STAT_FLOOR = 600

const FIX = 'bun tools/check-rules-fidelity.ts --update'

/** Every prose string and stat block in the dataset, each held to its scan floor. */
function collectItems(): { prose: LockItem[]; stats: LockItem[] } {
  const prose = collectProse()
  assertScanFloor('rules fidelity (prose strings)', prose.length, PROSE_FLOOR)
  const stats = collectStats()
  assertScanFloor('rules fidelity (stat blocks)', stats.length, STAT_FLOOR)
  return { prose, stats }
}

/** What `main` reads, writes and prints through; the defaults are the repo's. */
export type MainOptions = {
  collect?: () => { prose: LockItem[]; stats: LockItem[] }
  lockPath?: string
  baselinePath?: string
  log?: (line: string) => void
  error?: (line: string) => void
}

/** Run the gate (or `--prune` / `--update-baseline`); returns the exit code. */
export function main(
  argv: readonly string[] = process.argv.slice(2),
  {
    collect = collectItems,
    lockPath = LOCK_PATH,
    baselinePath = BASELINE_PATH,
    log = console.log,
    error = console.error,
  }: MainOptions = {}
): number {
  const { prose, stats } = collect()
  return runLockGate(argv, {
    items: [...prose, ...stats],
    lockPath,
    baselinePath,
    fix: FIX,
    comment: LOCK_COMMENT,
    reasons: Object.keys(PROSE_RULES),
    log,
    error,
  })
}

if (import.meta.main) process.exit(main())
