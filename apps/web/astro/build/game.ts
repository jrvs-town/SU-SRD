/**
 * SalvageUnion.io's game, as the SRD.town kit reads it (`@srdtown/core`'s `defineGame`).
 * `@srdtown/astro` builds `/api/info.json` from it.
 *
 * Books are keyed by `source`, as the data names them, with the edition of each the data cites and
 * the PDF's page count (su-rules `manifest.json`). The Starter Set is five booklets, each paginated
 * from 1, so its count is the longest booklet's. The edition is the 2.0a update, dated by Leyline
 * Press's announcement (2 August 2024).
 */
import type { GameConfig } from '@srdtown/core'
import { defineGame } from '@srdtown/core'
import { SITE_NAME } from '../../src/lib/documentHead'
import { compositionsCopy } from '../../src/messages/components-compositions'
import { endpointsCopy } from '../../src/messages/reference-endpoints'

const book = (title: string, edition: string, pages: number) => ({ title, edition, pages })

const BOOKS = {
  'Salvage Union Workshop Manual': book('Salvage Union Workshop Manual', '2.0a', 340),
  'Salvage Union Starter Set': book('Salvage Union Starter Set', '1.1', 80),
  'We Were Here First!': book('We Were Here First!', '2.0', 80),
  'False Flag': book('False Flag', '2.0a', 72),
  Rainmaker: book('Rainmaker', '2.0a', 84),
  'Reclamation of the Wastes': book('Reclamation of the Wastes', '1.1', 120),
  'Relics of a Time Gone By': book('Relics of a Time Gone By', '1.1', 2),
  "Thatcher's Mech Base": book("Thatcher's Mech Base", '1.1', 2),
  'The Hive': book('The Hive', '1.1', 2),
}

export const GAME: GameConfig = defineGame({
  id: 'salvage-union',
  name: 'Salvage Union',
  site: 'https://salvageunion.io',
  books: BOOKS,
  editions: [{ version: '2.0a', books: Object.keys(BOOKS), date: '2024-08-02', errata: [] }],
  licence: {
    name: endpointsCopy('licenceName'),
    url: 'https://leyline.press/pages/salvage-union-open-game-licence-1-0b',
    attribution: compositionsCopy('salvageUnionIsCopyrightedBy'),
    notices: [compositionsCopy('unofficialFanProject', { site: SITE_NAME })],
    text: 'verbatim',
    commercial: false,
    // The licence covers game text and mechanics only.
    excluded: [endpointsCopy('licenceNote')],
  },
  rules: { repo: 'jrvs-works/su-rules', extracted: 'extracted' },
})
