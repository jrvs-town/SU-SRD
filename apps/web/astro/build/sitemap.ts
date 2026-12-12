/**
 * The sitemap, written by `srdtown/astro` (Astro's own, `sitemap-index.xml`
 * over `sitemap-0.xml`): what SalvageUnion.io keeps out of it and dates.
 *
 * The app's public pages (`/build/`) have their own urlset,
 * `/build/sitemap.xml` (`apps/web/src/worker/publicPages.ts`), and the index
 * lists it, so the one `robots.txt` line reaches both.
 *
 * The kit keeps out the routes named here and the 404 and offline pages, and,
 * as a net under the names, any URL with a file's extension (a `.og.png`).
 */

import type { SitemapOptions } from 'srdtown/astro'
import { sitemapFilter } from 'srdtown/astro'
import { appPath } from '../../src/lib/appBase'
import { SITE_URL } from '../../src/lib/constants'
import { readChangelog } from '../../src/lib/gitChangelog'
import { dataModifiedFor } from '../../src/lib/gitDataDates'

/**
 * The pages kept out besides the kit's own (the 404 and the offline page):
 * the og card's screenshot surface (and anything under it), the search's results page (a query's,
 * noindexed), the sign-in's unavailable page (the Worker's, noindexed), and
 * the app's shell, whose public pages have their own (`build/sitemap.xml`).
 */
const NOT_IN_SITEMAP: readonly string[] = [
  '/og-card',
  '/og-card/*',
  '/build',
  '/search',
  '/sign-in-unavailable',
]

/**
 * A page's `<lastmod>`, only where history says it: an entity's page, its
 * patterns' and its schema's listing carry the date its data last changed
 * (`dataModifiedFor`), the changelog its newest day. Any other page, or a
 * shallow clone, carries none rather than a guess.
 */
export function lastmodFor(page: string): string | undefined {
  const [first] = new URL(page).pathname.split('/').filter(Boolean)
  if (!first) return undefined
  if (first === 'changelog') return readChangelog()[0]?.date
  return dataModifiedFor(first)
}

/** `srdtown({ sitemap })`. */
export const SITEMAP: SitemapOptions = {
  exclude: NOT_IN_SITEMAP,
  lastmod: lastmodFor,
  customSitemaps: [`${SITE_URL}${appPath('/sitemap.xml')}`],
}

/** Whether a route (`/chassis/mule/`) is listed in the sitemap. */
export function inSitemap(route: string): boolean {
  return sitemapFilter(NOT_IN_SITEMAP)(`${SITE_URL}${route}`)
}
