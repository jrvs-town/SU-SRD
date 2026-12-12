#!/usr/bin/env bun
/**
 * check-observability — the repo half of "can an error be reported at all?".
 *
 * Workers Issues is the error tracker (apps/web/src/worker/errorReports.ts).
 * It needs nothing in a Worker's code, so the ways to go blind are all wiring:
 * a browser app that never starts its reporter or whose Worker never routes
 * the report, a CSP that blocks the report before it leaves the page. Each
 * looks exactly like a healthy app with no errors. (A Worker that never turned
 * Issues on is the `workers` check's: tools/check-workers.ts reads every
 * wrangler.jsonc already.) This gate (the `observability` check, so every PR)
 * asserts:
 *
 *   1. the app's observability module posts to `ERROR_REPORT_PATH`,
 *   2. its init is CALLED from both entries: the static pages' islands and the
 *      app's `main.tsx`,
 *   3. its `public/_headers` CSP `connect-src` allows `'self'`, where it posts,
 *      and admits Cloudflare Web Analytics: `script-src` its beacon's origin,
 *      `connect-src` where the beacon posts page loads. The zone's automatic
 *      setup injects the beacon at the edge, so nothing in the source names
 *      it, and a CSP without the two origins records nothing: from the site's
 *      creation until 3.0.0 the dashboard counted one page load in six weeks.
 *   4. its Worker routes `ERROR_REPORT_PATH` to `handleErrorReport`.
 *
 * The rules are the kit's (`srdtown/worker/errors/check`); this file reads
 * SU's files for them. Every TypeScript assertion reads PARSED source, never raw text, through
 * `Bun.Transpiler` (which drops comments). These files are heavily commented,
 * and a text match is satisfied by the prose — an init call commented out.
 *
 * Usage: bun tools/check-observability.ts
 */

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cspProblems, wiringProblems } from 'srdtown/worker/errors/check'

/** The module that owns init, relative to the repo root. */
const MODULE_PATH = 'apps/web/src/lib/observability.ts'

/** The entries that must each CALL the init: the static pages' islands and the app's. */
const ENTRY_PATHS = ['apps/web/src/runtime/islands.client.ts', 'apps/web/src/main.tsx']

/** The CSP source: the `_headers` Workers Static Assets reads. */
const HEADERS_PATH = 'apps/web/public/_headers'

/** The Worker's routes, one of which answers the error reports. */
const WORKER_PATH = 'apps/web/src/worker/routes.ts'

function read(path: string): string | null {
  const full = join(process.cwd(), path)
  return existsSync(full) ? readFileSync(full, 'utf8') : null
}

/** A TS/TSX module as code, comments stripped; null when absent. */
function code(path: string): { path: string; code: string | null } {
  const text = read(path)
  const loader = path.endsWith('.tsx') ? 'tsx' : 'ts'
  return { path, code: text === null ? null : new Bun.Transpiler({ loader }).transformSync(text) }
}

const headers = read(HEADERS_PATH)
const failures = [
  ...wiringProblems({
    module: code(MODULE_PATH),
    entries: ENTRY_PATHS.map(code),
    worker: code(WORKER_PATH),
  }),
  ...(headers === null
    ? [`no CSP source found at ${HEADERS_PATH}: the error report is unguarded`]
    : cspProblems(HEADERS_PATH, headers)),
]

console.log('Checking observability wiring (module → entry → Worker → CSP)…')

if (failures.length > 0) {
  console.error(`\n✗ observability wiring failed:\n${failures.map((f) => `  ${f}`).join('\n')}\n`)
  process.exit(1)
}

console.log('✓ observability wiring OK')
