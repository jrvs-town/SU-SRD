/**
 * `/llms.txt` — the site summary for LLM crawlers.
 *
 * The kit's `llmsTxt` lays it out (llmstxt.org); its words are the catalogue's `llms*` keys
 * (`messages/reference-endpoints.ts`), shipped byte for byte. **Do not reflow them.**
 */

import { PRODUCT } from 'game-domain/product'
import { getEntitySlug } from 'salvageunion-reference'
import { llmsTxt } from 'srdtown/api'
import { apiSampleChassis } from '../../lib/apiSample'
import { SITE_URL } from '../../lib/constants'
import { schemaHref } from '../../lib/entityHref'
import { getEntitySchemas } from '../../lib/gameData'
import { endpointsCopy } from '../../messages/reference-endpoints'
import type { EndpointModule } from '../types'

function body(): string {
  const entitySchemas = getEntitySchemas()

  const contentCategories = entitySchemas
    .map((s) => `- ${s.displayNamePlural} (${s.description}): ${SITE_URL}${schemaHref(s.id)}`)
    .join('\n')

  const schemaIds = entitySchemas.map((s) => `- \`${s.id}\` — ${s.description}`).join('\n')

  const sampleSlug = getEntitySlug(apiSampleChassis())

  const guidesUrl = `${SITE_URL}${schemaHref('guides')}`

  // `{schemaId}`, `{slug}`, `{kind}` and `{id}` are the document's own URL patterns: said as written.
  return llmsTxt({
    title: endpointsCopy('llmsTitle'),
    summary: endpointsCopy('llmsSummary'),
    text: [endpointsCopy('llmsIntro', { build: PRODUCT.build, play: PRODUCT.play })],
    sections: [
      {
        heading: endpointsCopy('llmsCategoriesHeading'),
        text: endpointsCopy('llmsCategories', { contentCategories }),
      },
      { heading: endpointsCopy('llmsLicensingHeading'), text: endpointsCopy('llmsLicensing') },
      {
        heading: endpointsCopy('llmsRulesMapHeading'),
        text: endpointsCopy('llmsRulesMap', { guidesUrl, siteUrl: SITE_URL, slug: '{slug}' }),
      },
      {
        heading: endpointsCopy('llmsJsonApiHeading'),
        text: endpointsCopy('llmsJsonApi', {
          siteUrl: SITE_URL,
          sampleSlug,
          schemaIds,
          schemaId: '{schemaId}',
          slug: '{slug}',
        }),
      },
      {
        heading: endpointsCopy('llmsCharacterManagerHeading'),
        text: endpointsCopy('llmsCharacterManager', {
          siteUrl: SITE_URL,
          kind: '{kind}',
          id: '{id}',
        }),
      },
      {
        heading: endpointsCopy('llmsOtherPagesHeading'),
        text: endpointsCopy('llmsOtherPages', { siteUrl: SITE_URL }),
      },
    ],
  })
}

export const llmsTxtEndpoint: EndpointModule = {
  pattern: 'llms.txt',
  contentType: 'text/plain; charset=utf-8',
  body,
}
