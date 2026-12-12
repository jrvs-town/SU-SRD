import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { parseArgs, selectChecks, UsageError } from 'srdtown/gates'
import config, { CHECKS } from '../../gates.config'

/**
 * `gates.config.ts` is the one list of gates that `bun run check`, pre-push
 * and CI all run, through the kit's runner (`srdtown/gates`, which tests its
 * own semantics). These pin this repo's selection: a check dropped from a
 * profile is a check some path silently stops running.
 */

const parse = (argv: string[]) => parseArgs(argv, config)
const ids = (argv: string[]) => selectChecks(CHECKS, parse(argv)).map((c) => c.id)

describe('selection', () => {
  test('full runs every registered check but the nightly-only ones', () => {
    expect(ids([])).toEqual(CHECKS.filter((c) => c.profiles.join() !== 'nightly').map((c) => c.id))
  })

  test('nightly runs only the checks too slow for a PR', () => {
    expect(ids(['--profile=nightly'])).toEqual(['test-order'])
    for (const p of ['full', 'fast', 'pre-push', 'ci'])
      expect(ids([`--profile=${p}`])).not.toContain('test-order')
  })

  test('generated runs first, before anything that reads what it writes', () => {
    expect(CHECKS.filter((c) => c.first).map((c) => c.id)).toEqual(['generated'])
  })

  test('fast skips the suite, the network and regeneration', () => {
    const fast = ids(['--profile=fast'])
    for (const slow of ['test', 'test-workerd', 'audit', 'actionlint', 'generated']) {
      expect(fast).not.toContain(slow)
    }
    expect(fast).toContain('typecheck')
    expect(ids(['--fast'])).toEqual(fast)
  })

  test('pre-push is fast plus generated-file drift, and now includes the workflow gate', () => {
    expect(ids(['--profile=pre-push']).sort()).toEqual(
      [...ids(['--profile=fast']), 'generated'].sort()
    )
    expect(ids(['--profile=pre-push'])).toContain('workflows')
  })

  test('ci leaves the suite to its own job', () => {
    const ci = ids(['--profile=ci'])
    expect(ci).not.toContain('test')
    expect(ci).not.toContain('test-workerd')
    expect(ci).toContain('audit')
    expect(ci).toContain('actionlint')
  })

  test('a docs-only change runs the always-on checks and the repo invariants, not code-only ones', () => {
    const docs = ids(['--profile=ci', '--areas=docs'])
    expect(docs).toContain('doc-drift')
    expect(docs).toContain('data')
    expect(docs).toContain('biome')
    expect(docs).not.toContain('typecheck')
    expect(docs).not.toContain('generated')
    expect(docs).not.toContain('workflows')
    expect(docs).not.toContain('actionlint')
  })

  test('the audit runs only when a dependency manifest or the lockfile moved', () => {
    expect(ids(['--profile=ci', '--areas=code,docs'])).not.toContain('audit')
    expect(ids(['--profile=ci', '--areas=deps'])).toContain('audit')
    expect(ids([])).toContain('audit')
  })

  test('with no area active only the always-on checks run', () => {
    expect(ids(['--profile=ci', '--areas='])).toEqual(['biome', 'styling'])
  })

  test('positional ids override the profile; --skip removes', () => {
    expect(ids(['audit', 'styling'])).toEqual(['styling', 'audit'])
    expect(ids(['--skip=test,audit'])).not.toContain('test')
  })

  test('--jobs caps the parallelism, and --list / --verbose are switches', () => {
    expect(parse(['--jobs=3', '--list', '--verbose'])).toMatchObject({
      jobs: 3,
      list: true,
      verbose: true,
    })
    expect(() => parse(['--jobs=1.5'])).toThrow('--jobs needs a positive whole number, got "1.5"')
  })

  test('unknown ids, profiles, areas and flags are usage errors', () => {
    expect(() => parse(['nope'])).toThrow(UsageError)
    expect(() => parse(['--skip=nope'])).toThrow(UsageError)
    expect(() => parse(['--profile=quick'])).toThrow(UsageError)
    expect(() => parse(['--areas=web'])).toThrow(UsageError)
    expect(() => parse(['--jobs=0'])).toThrow(UsageError)
    expect(() => parse(['--frobnicate'])).toThrow(UsageError)
  })
})

describe('registry', () => {
  test('every check carries a one-line fix hint', () => {
    for (const c of CHECKS) {
      expect({ id: c.id, fix: c.fix.trim().length > 0 && !c.fix.includes('\n') }).toEqual({
        id: c.id,
        fix: true,
      })
    }
  })

  test('every command points at something that exists', async () => {
    const root = join(import.meta.dir, '..', '..')
    for (const c of CHECKS) {
      const script = c.cmd.find((part) => /\.(ts|sh)$/.test(part))
      if (!script) continue
      expect({
        id: c.id,
        exists: await Bun.file(join(root, c.cwd ?? '.', script)).exists(),
      }).toEqual({
        id: c.id,
        exists: true,
      })
    }
  })
})

test('prepare brings the reference files current through a bin that exists', async () => {
  const root = join(import.meta.dir, '..', '..')
  const bin = config.prepare?.cmd[0] ?? ''
  expect(await Bun.file(join(root, bin)).exists()).toBe(true)
})
