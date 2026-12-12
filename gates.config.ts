/**
 * The one gate registry, run by the SRD.town kit's runner (`@srdtown/gates`):
 * `bun run check` (profile `full`), `bun run check:fast`, lefthook's
 * pre-push (`--profile=pre-push`), CI's static-checks job (`--profile=ci
 * --areas=…`) and the nightly run (`--profile=nightly`) all read this list,
 * so no path keeps its own. Add a gate HERE, nowhere else.
 *
 * Profiles: `full` everything but the nightly-only checks; `fast` the inner
 * loop (no suite, no network, no regeneration); `pre-push` fast plus
 * generated-file drift; `ci` everything but the suite, which CI's own
 * `coverage` job runs; `nightly` the checks too slow for a PR.
 *
 * Order is launch order, so the long-running checks start first.
 * `generated` REWRITES committed files to diff them, so it runs first and
 * alone (`first`). Before any check, `prepare` brings the reference
 * package's generated files (gitignored build output half the checks read)
 * current once, so parallel checks never race to do it.
 *
 * Usage: `bun run check [<id> …] [--profile=<p> | --fast] [--areas=a,b]
 * [--skip=a,b] [--jobs=N] [--list] [--verbose]`
 */
import { type CheckSpec, defineGates } from '@srdtown/gates'

const ALL = ['full', 'fast', 'pre-push', 'ci'] as const
const REPO_INVARIANT = ['code', 'docs'] as const

/**
 * The registry. Order is launch order, so the long-running checks start first.
 * To add a gate, add it HERE — nowhere else lists checks.
 */
export const CHECKS: readonly CheckSpec[] = [
  {
    id: 'generated',
    guards:
      'committed generated files match their generators (registry block, route tree, Worker types)',
    fix: 'commit the files it just regenerated; never hand-edit a generated file; `bun tools/check-generated.ts --force` re-runs every generator',
    cmd: ['bun', 'tools/check-generated.ts'],
    first: true,
    // A failure leaves the regenerated files in place, so the rest still report.
    blocks: false,
    areas: ['code'],
    profiles: ['full', 'pre-push', 'ci'],
  },
  {
    id: 'test',
    guards:
      'the full test suite, every workspace (tools/ is one), each held to its line-coverage floor — what CI runs',
    fix: 'fix the test, or add tests to reach the floor (FLOORS in tools/run-coverage.ts); `bun --filter <workspace> test` reruns one workspace',
    cmd: ['bun', 'run', 'test:coverage'],
    profiles: ['full'],
  },
  {
    id: 'test-workerd',
    guards:
      "the rooms' Durable Object wiring inside workerd (apps/web/vitest.config.ts); CI's coverage job runs it by id",
    fix: 'fix the test; `bun --filter web test:workerd` reruns it',
    cmd: ['bun', '--filter', 'web', 'test:workerd'],
    areas: ['code'],
    profiles: ['full'],
  },
  {
    id: 'typecheck',
    guards: 'TypeScript across every workspace and test/',
    fix: 'fix the type error',
    cmd: ['bun', 'run', 'typecheck'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'astro-check',
    guards:
      "the `.astro` shells' types (`astro check` on TypeScript 6's API until 7.1 ships one, #1795)",
    fix: 'fix the type error it prints in apps/web/astro/',
    cmd: ['bun', '--filter', 'astro-check', 'check'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'knip',
    guards: 'no unused files, exports or dependencies',
    fix: 'delete what it lists; docs/ARCHITECTURE.md#dead-code covers the two exceptions',
    cmd: ['bun', 'run', 'knip'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'biome',
    guards:
      'lint, format, import order and the GritQL rules in packages/gates/biome/ (`biome ci .`)',
    fix: '`bun run format`, then fix what remains',
    cmd: ['bunx', 'biome', 'ci', '.'],
    profiles: ALL,
  },
  {
    id: 'data',
    guards: 'the reference dataset: ids, slugs, references, orphans, parity, …',
    fix: 'fix the data: each diagnostic names the file and record; `bun packages/salvageunion-reference/tools/validate.ts --only=<id>` reruns a subset',
    cmd: ['bun', 'tools/validate.ts'],
    cwd: 'packages/salvageunion-reference',
    areas: REPO_INVARIANT,
    profiles: ALL,
  },
  {
    id: 'rules-fidelity',
    guards:
      'every prose string in the dataset has a verdict in fidelity.lock.json for its current text (checked against the books)',
    fix: 'where the rules extract exists: `bun tools/check-rules-fidelity.ts --update`, then commit packages/salvageunion-reference/fidelity.lock.json; a deleted string needs only `bun tools/check-fidelity-lock.ts --prune`',
    cmd: ['bun', 'tools/check-fidelity-lock.ts'],
    areas: REPO_INVARIANT,
    profiles: ALL,
  },
  {
    id: 'rules-fidelity-books',
    guards:
      "every lock entry's verdict and stamp are what the books give now (a hand-written entry fails); passes with a notice where no rules extract or su-rules checkout is present",
    fix: '`bun tools/check-rules-fidelity.ts --update`, then commit the lock; a changed verdict is a prose fix or a ruling to review first. `--verify` fails where the books are missing',
    cmd: ['bun', 'tools/check-rules-fidelity.ts'],
    areas: REPO_INVARIANT,
    profiles: ['full'],
  },
  {
    id: 'page-anchors',
    guards:
      "every in-page `#` link on the built reference pages lands on an element; the build refuses a finding too. Passes with a notice where no build is on disk (the app's own in-page links are held by its landing pages' tests)",
    fix: 'give the target the id the link names, or point the link at an id its page has; `bun run build`, then `bun tools/check-page-anchors.ts` reruns it',
    cmd: ['bun', 'tools/check-page-anchors.ts'],
    areas: ['code'],
    profiles: ['full'],
  },
  {
    id: 'doc-drift',
    guards:
      'cited paths, bun scripts and markdown links exist; no agent doc repeats a retired claim; each ADR once in ARCHITECTURE.md and named in the entry of any ADR it amends; ARCHITECTURE.md entries are a headline plus at most two lines; each Area carries a slug anchor and is cited by it, never by number; doc size budgets and session loads; no code comment narrates history',
    fix: 'each failure prints its own fix; `bun tools/check-doc-drift.ts --only=<id>` reruns one check (ids and fixes: tools/docDriftChecks.ts)',
    cmd: ['bun', 'tools/check-doc-drift.ts'],
    areas: REPO_INVARIANT,
    profiles: ALL,
  },
  {
    id: 'canon',
    guards:
      'every law in docs/design-system (ruleset §, K, E, N, C, R) names the gate or test that holds it, and each named gate exists',
    fix: "name the law's gate in CANON (packages/gates/lib/canon.ts), or cut the law; `bun tools/check-canon.ts --list` prints the map",
    cmd: ['bun', 'tools/check-canon.ts'],
    areas: REPO_INVARIANT,
    profiles: ALL,
  },
  {
    id: 'observability',
    guards:
      'browser errors reach Workers Issues: reporters started and routed, CSP, and its Web Analytics origins',
    fix: 'restore the wiring the failure names: the init call, the Worker route or the CSP',
    cmd: ['bun', 'tools/check-observability.ts'],
    areas: REPO_INVARIANT,
    profiles: ALL,
  },
  {
    id: 'workers',
    guards:
      'the Workers share one shape: src/worker/index.ts, one script set, Env types, equal shared wrangler keys, Workers Logs + Issues + source maps on',
    fix: 'make the app match the others (tools/check-workers.ts names each rule); a new Worker joins WORKERS there',
    cmd: ['bun', 'tools/check-workers.ts'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'rules-home',
    guards:
      'no rules- or model-named module sits in a product folder (apps/web/src/components/, build/, play/), and build/ and play/ export no numeric constant',
    fix: 'move a rule (or its number) to a rules home, or name a view-model `<name>.model.ts`',
    cmd: ['bun', 'tools/check-rules-home.ts'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'test-layout',
    guards:
      'every *.test.ts(x) sits in a __tests__/ directory; every workspace has the one test script',
    fix: "git mv the test into a __tests__/ beside its subject (deepen its relative paths); set the workspace's test script to TEST_SCRIPT (tools/check-test-layout.ts)",
    cmd: ['bun', 'tools/check-test-layout.ts'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'migrations',
    guards:
      'a D1 migration on main is never edited or deleted; a new one numbers after them, and drops or renames only with a `-- contract:` line',
    fix: 'put the change in a new, higher-numbered migration; a drop or rename ships once no deployed Worker reads it (docs/ARCHITECTURE.md#deploy)',
    cmd: ['bun', 'tools/check-migrations.ts'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'file-size',
    guards: 'no source file over 600 lines; the files already over are held at their size',
    fix: 'split the file into modules; lower its OVER_BUDGET entry in tools/check-file-size.ts when it shrinks, delete it once within 600 lines; never raise or add one',
    cmd: ['bun', 'tools/check-file-size.ts'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'workflows',
    guards: 'CI aggregate gate, path filters, bunx pinning, deploy order, production-secret env',
    fix: 'each message names the file and the fix; `bun tools/check-workflows.ts --only=<id>` reruns one',
    cmd: ['bun', 'tools/check-workflows.ts'],
    // Reads only .github/ and the manifests, all of them `code`.
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'styling',
    guards:
      'every rule set but copy: design and chrome tokens, styling ownership, the stylesheet entry, the su- class prefix, no tech-level header ground, entity nesting (N2, N3, N5), chrome laws (K1, K9), select mode (R15), control laws (K11, K10)',
    fix: "follow the rule's printed fix; `bun tools/check-rule-sets.ts --only=<set> --report` lists every finding",
    cmd: ['bun', 'tools/check-rule-sets.ts', '--group=styling'],
    profiles: ALL,
  },
  {
    id: 'copy',
    guards:
      'copy capitalises the game terms keywords.json and the dataset capitalise; no TL, prose Heat Cap or off-spelling of the product; every word the app draws is in the message catalogue',
    fix: 'write the spelling the finding names; `--report` lists every finding; a string moves into apps/web/src/messages/',
    cmd: ['bun', 'tools/check-rule-sets.ts', '--group=copy'],
    areas: ['code'],
    profiles: ALL,
  },
  {
    id: 'audit',
    guards: 'no advisory, at any severity, in the dependency tree',
    fix: 'upgrade or override the vulnerable package (docs/ARCHITECTURE.md#audit)',
    // The root `audit` script, which e2e-nightly.yml's `audit` job also runs:
    // one command, one suppression list (docs/ARCHITECTURE.md#audit).
    cmd: ['bun', 'run', 'audit'],
    // A PR that moves neither bun.lock nor a manifest cannot change the tree;
    // the nightly run catches a new advisory against the unchanged one.
    areas: ['deps'],
    profiles: ['full', 'ci'],
  },
  {
    id: 'test-order',
    guards:
      "each workspace's test files in one non-isolated process, path order then reversed: no test passes only because of what an earlier file left behind",
    fix: 'reset the state the leaking file leaves (afterEach/afterAll, mock.restore, a fresh instance); `bun tools/check-test-order.ts <workspace>` reruns one',
    cmd: ['bun', 'tools/check-test-order.ts'],
    areas: ['code'],
    profiles: ['nightly'],
  },
  {
    id: 'actionlint',
    guards: 'actionlint + zizmor over .github/ (pinned, hash-verified binaries)',
    fix: "fix the finding; zizmor's config is .github/zizmor.yml",
    cmd: ['tools/lint-workflows.sh'],
    // Reads only .github/ (workflows, actions and its two config files), all `code`.
    areas: ['code'],
    profiles: ['full', 'ci'],
  },
]

export const CHECK_IDS: readonly string[] = CHECKS.map((c) => c.id)

export default defineGates({
  profiles: ['full', 'fast', 'pre-push', 'ci', 'nightly'],
  areas: ['code', 'docs', 'deps'],
  prepare: {
    // The reference package's bin, linked into tools/ (that workspace declares the package).
    cmd: ['tools/node_modules/.bin/ref-generate'],
    does: 'bring the reference package\'s generated files current (lib/generated/ and schemas/)',
  },
  checks: CHECKS,
})
