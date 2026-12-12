/**
 * Where SU's rules extract is, on the kit's `srdtown/rules`: `$RULES_EXTRACT_DIR` when it
 * exists, this checkout's `rules/extracted`, the main checkout's, or a sibling
 * `su-rules/extracted` (a cloud session that attached the private repo). The extract is written by
 * `bun run rules:extract` (PDFs in `rules/`), or in su-rules by
 * `bun run rules:extract --manifest ../su-rules`. The kit's extract replaces the folder: a `.txt` in
 * `rules/extracted/` with no PDF behind it is removed.
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { findExtractDir as kitFindExtractDir } from 'srdtown/rules'

export type { Layer } from 'srdtown/rules'
export { LAYER_DIR } from 'srdtown/rules'

const REPO = join(import.meta.dir, '..')

/**
 * The extract directory, or undefined when none is found. A `RULES_EXTRACT_DIR` that does not
 * exist falls through to the other places (the kit would return it as given).
 */
export function findExtractDir(
  env: Readonly<Record<string, string | undefined>> = process.env,
  repoRoot: string = REPO
): string | undefined {
  const given = env.RULES_EXTRACT_DIR
  const usable = given && existsSync(given) ? env : { ...env, RULES_EXTRACT_DIR: undefined }
  return kitFindExtractDir({ repoRoot, rulesRepo: 'su-rules', env: usable })
}
