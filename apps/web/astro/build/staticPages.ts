/**
 * The HTML pages `public/` copies into the build as they are (the greembeem
 * page): `srdtown/astro` checks the pages Astro rendered, so these get the
 * same dead-link and UUID-link refusals here, through the kit's own checks.
 */

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { deadLinks, linkFacts, readBuild, redirectsFile, uuidLinks } from 'srdtown/astro'

const trim = (route: string): string => `/${route.replace(/^\/+|\/+$/g, '')}`

/**
 * Every dead or UUID link on a built HTML page that is not one of `rendered`
 * (the routes Astro rendered). `answers` says which paths the app answers.
 */
export async function staticPageLinkProblems(
  distDir: string,
  rendered: readonly string[],
  answers: (path: string) => boolean
): Promise<string[]> {
  const build = await readBuild(distDir)
  const astro = new Set(rendered.map(trim))
  const pages = build.pages.filter((page) => !astro.has(trim(page.route)))
  if (pages.length === 0) return []
  const moved = build.files.has('/_redirects')
    ? redirectsFile(await readFile(join(distDir, '_redirects'), 'utf-8'))
    : { sources: new Set<string>(), patterns: [] }
  const facts = linkFacts(
    {
      files: build.files,
      redirects: moved.sources,
      onDemand: [],
      // The kit writes the sitemap after this check.
      served: [...moved.patterns, /^\/sitemap-[a-z0-9-]+\.xml$/],
    },
    { onDemand: answers }
  )
  return [...deadLinks(pages, facts), ...uuidLinks(pages, facts)]
}
