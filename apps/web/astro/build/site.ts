/**
 * site — the build's own steps around Astro's (ADR-065).
 *
 * After the pages are written (`bun run build` regenerates the nav catalog,
 * `./genNavCatalog`, before Astro starts): SalvageUnion.io's own refusals,
 * which keep a broken build from looking like a finished one, the app's
 * public pages, and the service worker over the site, since its precache
 * needs the home page. `srdtown/astro` runs after this: its refusals (dead
 * links, UUID links, an unstyled home page) and the sitemap, which the
 * service worker does not precache.
 */

import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AstroIntegration } from 'astro'
import { BuildRefusal } from 'srdtown/astro'
import type { VitePluginPWAAPI } from 'vite-plugin-pwa'
import { writePublicPages } from './appPlugins'
import { assertUrlSafeAssets } from './assetNames'
import { assertNoDeadAnchors } from './deadAnchors'
import { executableInlineScripts, scriptHash, withScriptHashes } from './inlineScripts'
import { assertNoRawMarkup, findRawMarkup } from './rawMarkup'
import { blockRenderOnEntry, entryImports, entryOf } from './renderBlockingEntry'
import { staticPageLinkProblems } from './staticPages'

/** Astro's island runtime and its directives, with room to spare. */
const MAX_INLINE_SCRIPTS = 12

/** A built page's route without its trailing slash (`/` stays `/`). */
const routeOf = (pathname: string): string => `/${pathname.replace(/^\/+|\/+$/g, '')}`

/** The dist file Astro wrote for a page (`build.format: 'directory'`, the 404 at `404.html`). */
const fileOf = (route: string): string =>
  route === '/' ? 'index.html' : route === '/404' ? '404.html' : `${route.slice(1)}/index.html`

/**
 * `pwa` is the service worker plugin's API, to generate it over the finished
 * site; `appAnswers` says which paths the app answers (`./appRoutes`).
 */
export function site({
  pwa,
  appAnswers,
}: {
  pwa: () => VitePluginPWAAPI | undefined
  appAnswers: (path: string) => boolean
}): AstroIntegration {
  return {
    name: 'salvageunion-site',
    hooks: {
      'astro:build:done': async ({ dir, pages, logger }) => {
        const distDir = fileURLToPath(dir)
        const routes = pages
          .map(({ pathname }) => routeOf(pathname))
          // Endpoints: a file name (`llms.txt`, `_redirects`), not a page.
          .filter((route) => !/^[_.]|\./.test(route.split('/').pop() ?? ''))

        // The kit's home check takes any <style> for a stylesheet, and every page
        // has the fonts' inline one: refuse a home page that links no bundled CSS.
        const home = await readFile(join(distDir, 'index.html'), 'utf-8')
        if (!/rel="stylesheet"/.test(home)) {
          throw new Error('[build] refusing to finish: the home page links no stylesheet.')
        }

        // The page script paints with the page (`./renderBlockingEntry`):
        // every reference page names the same chunk, so its imports are read once.
        const entry = entryOf(home)
        if (!entry) {
          throw new Error("[build] refusing to finish: the home page's head has no page script.")
        }
        const imports = await entryImports(distDir, entry)

        const raw: string[] = []
        const inline = new Set<string>()
        for (const route of routes) {
          const file = join(distDir, fileOf(route))
          const built = await readFile(file, 'utf-8')
          const html = blockRenderOnEntry(built, imports)
          if (html !== built) await writeFile(file, html)
          const found = findRawMarkup(html)
          if (found !== undefined) raw.push(`${route}: ${found}`)
          for (const script of executableInlineScripts(html)) inline.add(script)
        }
        assertNoRawMarkup(raw)
        // Astro's island runtime and directives: a handful, the same on every
        // page. Many more means a page inlines a script of its own.
        if (inline.size > MAX_INLINE_SCRIPTS) {
          throw new Error(
            `[build] ${inline.size} distinct inline scripts (at most ${MAX_INLINE_SCRIPTS}): load a page's own script by URL`
          )
        }
        const headersFile = join(distDir, '_headers')
        const headers = await readFile(headersFile, 'utf-8')
        await writeFile(headersFile, withScriptHashes(headers, [...inline].map(scriptHash)))
        await assertUrlSafeAssets(distDir)
        // `public/`'s own HTML, which the kit's refusals (after this) leave alone.
        const links = await staticPageLinkProblems(distDir, routes, appAnswers)
        if (links.length > 0) throw new BuildRefusal(links)
        await assertNoDeadAnchors(distDir)

        writePublicPages(distDir, process.env.VITE_SITE_ORIGIN)

        const api = pwa()
        if (!api) throw new Error('[build] the service worker plugin is missing')
        await api.generateSW()
        logger.info('sw.js over the finished site')
      },
    },
  }
}
