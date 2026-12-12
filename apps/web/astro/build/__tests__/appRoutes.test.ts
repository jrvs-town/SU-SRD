/**
 * NO DEAD LINKS. `srdtown/astro` scans every page the build wrote; this
 * suite covers the part it asks the site, which app paths open a page, against
 * the app's real route tree.
 */

import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { appAnswers, appAnswersFrom, appRouteMatchers } from '../appRoutes'

const ROUTE_TREE = fileURLToPath(new URL('../../../src/routeTree.gen.ts', import.meta.url))
const answers = appAnswers(readFileSync(ROUTE_TREE, 'utf-8'))

describe('the app answers', () => {
  it('its routes, with or without a trailing slash, each param one segment', () => {
    for (const path of [
      '/build/',
      '/build/sign-in',
      '/build/patterns/',
      '/build/starter',
      '/build/starter/pilot/starter-pilot-bonesaw',
      '/build/mechs/new',
      '/campaigns/',
      '/campaigns/abc/mediate',
    ]) {
      expect(answers(path)).toBe(true)
    }
  })

  it('never an SRD path under the app, which its shell answers with Page Not Found', () => {
    expect(answers('/build/abilities/mech-gyver')).toBe(false)
    expect(answers('/build/chassis/mule/')).toBe(false)
    expect(answers('/build/build/mechs/new')).toBe(false)
    expect(answers('/build/starter/pilot/x/y')).toBe(false)
  })

  it('nothing outside its roots: the reference pages are files', () => {
    expect(answers('/chassis/mule/')).toBe(false)
    expect(answers('/')).toBe(false)
  })

  it('reads the route tree file on the first question', () => {
    expect(appAnswersFrom(ROUTE_TREE)('/build/mechs/new')).toBe(true)
  })

  it('a route tree that names no routes is refused outright', () => {
    expect(() => appRouteMatchers('export const routeTree = {}')).toThrow(/names no routes/)
  })
})
