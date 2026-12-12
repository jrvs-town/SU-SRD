/**
 * Pure shaping helpers shared by the bot's container builders — no Discord
 * objects, so everything here is unit-testable.
 */

import { familyCredit } from 'srdtown/bot'

/**
 * Attribution carried by every roll surface: the JRVS.works family's credit
 * line (`familyCredit`, shared by every family bot), crediting RANDSUM for the
 * dice and JRVS.works. That credit is not optional — it rides on its own
 * subtext line, separate from the "recorded to a Game" signal so that a real,
 * personal game fact is never buried inside licensing boilerplate.
 */
export const ROLL_ATTRIBUTION: string = familyCredit()
