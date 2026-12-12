/**
 * `/api/v1/…` — the Dataset API, version 1 (ADR-056).
 *
 * The same committed files `/schema/*` serves, at a versioned address with a
 * written stability promise (the `/api/` page): within v1 a change only ever
 * adds. Four kinds of file, every one a static output:
 *
 *   - `api/v1/index.json`: the manifest, every schema with its URLs, item
 *     count and a content hash, so a consumer can tell what changed without
 *     downloading it.
 *   - `api/v1/<schemaId>.json`: every entity of a schema, `data/<id>.json`
 *     verbatim.
 *   - `api/v1/<schemaId>.schema.json`: its JSON Schema, the generated file
 *     with only `$id` changed to this URL.
 *   - `api/v1/<schemaId>/<slug>.json`: one entity, as `/schema/…/item/` serves it.
 *
 * The schemas are `getEntitySchemas()`, the set every other surface publishes
 * (`schemaSurfaceParity.test.ts`), plus `actions`: data only, with no pages and
 * no per-entity files. Systems, modules, equipment and abilities name their
 * actions, and an action holds the type, cost, range, damage and traits, so
 * without it the API cannot say what a weapon does.
 */

import { datasetManifestWith, datasetUrls, jsonFile, withSchemaId } from 'srdtown/api'
import { sha256HexSync } from 'srdtown/api/node'
import { API_VERSION } from '../../lib/apiV1Paths'
import { SITE_URL } from '../../lib/constants'
import { getEntitySchemas, getSchemaCatalog } from '../../lib/gameData'
import { readReferenceFile } from '../../lib/referenceFiles'
import { getItemStaticPaths } from '../../lib/staticPaths'
import { endpointsCopy } from '../../messages/reference-endpoints'
import type { EndpointModule, StaticPath } from '../types'
import { committedRow } from './itemJson'

/** The tree's absolute URLs: `urls.data('chassis')`. */
const urls = datasetUrls(SITE_URL, API_VERSION)

/**
 * The generated JSON Schema with its `$id` naming the v1 URL. A text edit of
 * the one `$id`, so the file stays byte for byte what the generator wrote
 * everywhere else.
 */
function v1SchemaBody(schemaFile: string, schemaId: string): string {
  return withSchemaId(readReferenceFile(schemaFile), urls.schema(schemaId))
}

/** The schemas v1 serves only as data: no page, no per-entity file. */
const DATA_ONLY_SCHEMAS = ['actions'] as const

/** Every schema v1 serves whole: the published entity schemas, then the data-only ones. */
function apiV1Schemas() {
  const dataOnly = getSchemaCatalog().schemas.filter((schema) =>
    (DATA_ONLY_SCHEMAS as readonly string[]).includes(schema.id)
  )
  return [
    ...getEntitySchemas().map((schema) => ({ ...schema, dataOnly: false })),
    ...dataOnly.map((schema) => ({ ...schema, dataOnly: true })),
  ]
}

/** The manifest at `/api/v1/index.json`: the kit's, with its list named `schemas`. */
export function apiV1Manifest() {
  const { collections, ...head } = datasetManifestWith(
    {
      site: SITE_URL,
      version: API_VERSION,
      name: endpointsCopy('datasetApiName'),
      docs: `${SITE_URL}/api/`,
      licence: {
        name: endpointsCopy('licenceName'),
        url: 'https://leyline.press/pages/salvage-union-open-game-licence-1-0b',
        note: endpointsCopy('licenceNote'),
      },
      stability: endpointsCopy('stability'),
      // A data-only schema is read whole: its rows are named by the entities that use them.
      collections: apiV1Schemas().map((schema) => ({
        id: schema.id,
        name: schema.displayNamePlural,
        description: schema.description,
        itemCount: schema.itemCount,
        data: readReferenceFile(schema.dataFile),
        dataOnly: schema.dataOnly,
      })),
    },
    sha256HexSync
  )
  return { ...head, schemas: collections }
}

export const apiV1IndexEndpoint: EndpointModule = {
  pattern: 'api/v1/index.json',
  contentType: 'application/json',
  // Published without a closing newline since v1 began: the bytes stay.
  body: () => jsonFile(apiV1Manifest(), { newline: false }),
}

type SchemaParams = { schemaId: string }

export const apiV1DataEndpoint: EndpointModule<SchemaParams, { dataFile: string }> = {
  pattern: 'api/v1/[schemaId].json',
  getStaticPaths: (): StaticPath<SchemaParams, { dataFile: string }>[] =>
    apiV1Schemas().map((schema) => ({
      params: { schemaId: schema.id },
      props: { dataFile: schema.dataFile },
    })),
  contentType: 'application/json',
  body: ({ props }) => readReferenceFile(props.dataFile),
}

export const apiV1SchemaEndpoint: EndpointModule<SchemaParams, { schemaFile: string }> = {
  pattern: 'api/v1/[schemaId].schema.json',
  getStaticPaths: (): StaticPath<SchemaParams, { schemaFile: string }>[] =>
    apiV1Schemas().map((schema) => ({
      params: { schemaId: schema.id },
      props: { schemaFile: schema.schemaFile },
    })),
  contentType: 'application/json',
  body: ({ params, props }) => v1SchemaBody(props.schemaFile, params.schemaId),
}

type ItemParams = { schemaId: string; itemId: string }
type ItemProps = ReturnType<typeof getItemStaticPaths>[number]['props']

export const apiV1ItemEndpoint: EndpointModule<ItemParams, ItemProps> = {
  pattern: 'api/v1/[schemaId]/[itemId].json',
  getStaticPaths: getItemStaticPaths,
  contentType: 'application/json',
  body: ({ props }) => jsonFile(committedRow(props.item), { indent: 0, newline: false }),
}
