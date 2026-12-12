/**
 * Which paths the app answers, for the build's dead-link refusal
 * (`srdtown/astro`'s `refuse.deadLinks.onDemand`). The Worker has a
 * catch-all route, and the app's shell answers every path under its base with
 * a 200 and draws its own Page Not Found, so a dead app link passes any route
 * pattern or status check; only the app's route tree can tell.
 */

import { readFileSync } from 'node:fs'
import { routeInApp } from 'game-domain/appAddress'

/** The route tree's `fullPaths` union: one quoted route per line. */
const FULL_PATHS = /fullPaths:\s*((?:\s*\|\s*'[^']*')+)/

/** A path without its trailing slash (`/` stays `/`). */
const bare = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path)

/** The app's routes, from the generated route tree's source, as matchers (`$param` is one segment). */
export function appRouteMatchers(routeTreeSource: string): RegExp[] {
  const union = FULL_PATHS.exec(routeTreeSource)?.[1]
  if (!union) throw new Error('[build] the route tree names no routes (fullPaths)')
  return [...union.matchAll(/'([^']*)'/g)].map(([, route]) => {
    const source = bare(route as string)
      .split('/')
      .map((segment) =>
        segment.startsWith('$') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      )
      .join('/')
    return new RegExp(`^${source || '/'}$`)
  })
}

/** Whether a site path is a page of the app: a path under its roots that its route tree names. */
export function appAnswers(routeTreeSource: string): (path: string) => boolean {
  const routes = appRouteMatchers(routeTreeSource)
  return (path) => {
    const route = routeInApp(bare(path))
    return route !== null && routes.some((matcher) => matcher.test(bare(route)))
  }
}

/**
 * {@link appAnswers} over the route tree file, read on the first question:
 * after the build, when the router plugin has written it.
 */
export function appAnswersFrom(routeTreeFile: string): (path: string) => boolean {
  let answers: ((path: string) => boolean) | undefined
  return (path) => {
    answers ??= appAnswers(readFileSync(routeTreeFile, 'utf-8'))
    return answers(path)
  }
}
