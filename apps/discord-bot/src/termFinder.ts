/**
 * The Salvage Union terms a chat message names — what "Look up in Salvage
 * Union" (the message context menu) answers with.
 *
 * Matching is by the names the book prints, longest first, so "Reactor
 * Overload" wins over "Reactor". A roll-table row's label counts too ("Reactor
 * Overheat" finds the Reactor Overload table, at its 11–19), because players
 * quote results, not table names.
 *
 * A single word must be capitalised as the book capitalises a game term
 * ("Vulnerable"): chat is full of ordinary words that are also glossary
 * entries ("cover", "hot", "range"), and a lookup that answers every one of
 * them is noise. A name of two words or more is distinctive enough to match in
 * any case. A possessive ("the Mule's legs") names its term. The matching
 * itself is the kit's `createTermFinder`; this file brings Salvage Union's
 * names, its tie-breaks and its row labels.
 */

import type { RefEntity } from 'salvageunion-reference'
import {
  getDataMaps,
  getSchemaCatalog,
  isSchemaName,
  nameRefIndex,
  toEntityModel,
} from 'salvageunion-reference'
import type { Term } from 'srdtown/bot'
import { createTermFinder } from 'srdtown/bot'
import type { LookupHit } from './lookupCard'

/** A term found in a message: the entry, the words that named it, and the row a label matched. */
export type FoundTerm = { hit: LookupHit; matched: string; row?: string }

/** The most terms one answer lists. */
const MAX_TERMS = 5

/**
 * A name chat can match: whole words (a hyphen or apostrophe inside a word)
 * joined by single spaces. A name with other punctuation ("Well actually...")
 * would match plain chat once the kit drops its marks, so it is left out, as it
 * always was here.
 */
const PLAIN_NAME =
  /^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*(?: [\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*)*$/u

const plainKey = (text: string): string => text.trim().replace(/\s+/g, ' ').toLowerCase()

type IndexEntry = { hit: LookupHit; row?: string }

/**
 * Every entry's name, then every roll-table row label, in the order a shared
 * name should resolve (the kit keeps the first term given a name).
 *
 * A name several kinds share means what the SRD's prose links it to: the
 * package's name index (`nameRefIndex`) and its order of kinds. A name it does
 * not hold (a kind outside it, or two of one kind) means the first entry in
 * catalog order. A name always beats a row label that happens to read the same.
 */
function terms(): Term<IndexEntry>[] {
  const { dataMap } = getDataMaps()
  const hits = new Map<string, LookupHit>()
  const named: Term<IndexEntry>[] = []
  const labels: Term<IndexEntry>[] = []
  for (const schema of getSchemaCatalog().schemas) {
    if (schema.meta || !isSchemaName(schema.id)) continue
    const schemaName = schema.id
    for (const entity of (dataMap[schemaName] as RefEntity[] | undefined) ?? []) {
      const hit: LookupHit = { schemaName, entity: { ...entity, schemaName } }
      if ('id' in entity && entity.id) hits.set(`${schemaName}::${entity.id}`, hit)
      const name = 'name' in entity && typeof entity.name === 'string' ? entity.name : ''
      if (name) named.push({ name: name.trim(), value: { hit } })
      if (schemaName === 'roll-tables') {
        const table = toEntityModel(hit.entity).table
        for (const row of table?.kind === 'bands' ? table.rows : []) {
          if (row.label)
            labels.push({
              name: row.label.trim(),
              value: { hit, row: row.key },
            })
        }
      }
    }
  }
  const preferred: Term<IndexEntry>[] = []
  for (const [key, [first]] of Object.entries(nameRefIndex().index)) {
    const hit = first && hits.get(`${first.ref.schemaName}::${first.ref.id}`)
    // The index is keyed lower-case; the entry's own name keeps its capital.
    const name =
      hit && 'name' in hit.entity && typeof hit.entity.name === 'string' ? hit.entity.name : ''
    if (hit && plainKey(name) === key) preferred.push({ name: name.trim(), value: { hit } })
  }
  return [...preferred, ...named, ...labels].filter((term) => PLAIN_NAME.test(term.name))
}

/** Every match: a table and one of its rows are one answer here, so the cap comes after. */
const finder = createTermFinder(terms, { max: Number.POSITIVE_INFINITY })

/** The terms a message names, in the order it names them, each entry once. */
export function findTerms(text: string, max = MAX_TERMS): FoundTerm[] {
  const found: FoundTerm[] = []
  const seen = new Set<string>()
  for (const { value, matched } of finder(text)) {
    if (found.length >= max) break
    const id = `${value.hit.schemaName}::${value.hit.entity.id}`
    if (seen.has(id)) continue
    seen.add(id)
    found.push({ hit: value.hit, matched, ...(value.row ? { row: value.row } : {}) })
  }
  return found
}
