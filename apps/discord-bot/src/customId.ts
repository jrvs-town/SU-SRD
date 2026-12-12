/**
 * Stateless button plumbing for the bot's interactive "Roll again" / "Roll on
 * this table" buttons.
 *
 * Discord message components carry no server state — everything the button
 * handler needs to re-run a roll must ride in the `customId` string (capped at
 * 100 chars by Discord). We namespace every id `su:<action>:<payload>` so it
 * never collides with another bot's components, and parse it back on click.
 *
 * This is a LEAF module (it imports only the kit): command handlers import it
 * to build ids; the button router (`buttons.ts`) imports it to parse them.
 * Keeping it free of the command modules avoids an import cycle.
 */

import { customIds } from 'srdtown/bot'

/**
 * The actions a button can re-invoke. `roll` re-rolls a named Salvage Union
 * table (shared by the roll subcommand's result and the lookup card's
 * "Roll the Die" button); `lookup` returns the `/su lookup` card for a
 * named roll-table (the "See table" button on a roll result); `post`
 * re-renders a PRIVATE roll publicly; `table` answers privately with the
 * whole table, the roll's row marked; `read` answers privately with one action of a long lookup card, whose index
 * row carries the button (`<entry key>|<action slug>`); `open` is a lookup
 * card's linked-entries menu, which answers privately with the picked entry's
 * card (the entry key rides in the option's value, the payload names the card
 * the menu is on). `open` is deliberately not the retired `peek`: an older
 * message's pattern picker must keep answering "no longer supported".
 *
 * `post` and `table` are the actions whose payload is a RESULT rather than a
 * request (`table` marks the row the roll landed on).
 * Every other button re-rolls, which is correct for them and wrong here: a
 * "post this to the channel" button that rolled again would share a different
 * outcome from the one the player just looked at, silently. Encoding the roll
 * means the shared result is provably the one they saw, and it still needs no
 * backend — `resultForTable` is pure, so the same table and the same die give
 * the same entry forever.
 */
const ACTIONS = ['roll', 'lookup', 'post', 'table', 'read', 'open'] as const

export type ButtonAction = (typeof ACTIONS)[number]

/**
 * Every id is `su:<action>:<payload>` (the kit's `customIds`, namespaced so it
 * never collides with another bot's components); Discord caps it at 100
 * characters.
 */
const ids = customIds({ namespace: 'su', actions: ACTIONS, retired: ['peek'] })

export type ParsedCustomId = { action: ButtonAction; payload: string }

/** Build a namespaced customId, or null if the payload would exceed the cap. */
export function makeCustomId(action: ButtonAction, payload: string): string | null {
  return ids.make(action, payload)
}

/**
 * Parse a namespaced customId back into its action + payload. Returns null for
 * anything that isn't one of our live ids: other bots' components, a retired
 * action, or an id with no payload. The payload may itself contain `:`.
 */
export function parseCustomId(customId: string): ParsedCustomId | null {
  if (customId.split(':').length < 3) return null
  const parsed = ids.parse(customId)
  return parsed.kind === 'press' ? { action: parsed.action, payload: parsed.payload } : null
}

/**
 * Encode a rolled result so it can be re-rendered verbatim: `<table>|<n>` for a
 * flat roll, `<table>|<column>|<entry>` for a columns table.
 *
 * `|` rather than `:` because `parseCustomId` re-joins everything after the
 * action, and a table name may itself contain a colon.
 */
export function encodeRollResult(tableName: string, rolls: number[]): string {
  return [tableName, ...rolls.map(String)].join('|')
}

/**
 * A re-roll REQUEST: the table, and the Discord id of the one person who may
 * press it — `<table>|<userId>`. Only the person who rolled re-rolls; anyone
 * else rolls their own with `/su roll`. A bare table name (every button posted
 * before this, and the lookup card's "Roll the Die", which is a first
 * roll) carries no owner and stays open to anyone. Table names hold no `|`.
 */
export function encodeRollRequest(tableName: string, ownerId?: string, isPrivate = false): string {
  if (!ownerId) return tableName
  return isPrivate ? `${tableName}|${ownerId}|p` : `${tableName}|${ownerId}`
}

/** A decoded re-roll request. */
export type RollRequest = { tableName: string; ownerId?: string; isPrivate: boolean }

/**
 * The inverse of {@link encodeRollRequest}. A re-roll shares its first roll's
 * status: a trailing `|p` marks a private one, so its re-roll answers privately
 * too.
 */
export function decodeRollRequest(payload: string): RollRequest {
  const [tableName = '', ownerId, flag] = payload.split('|')
  return ownerId ? { tableName, ownerId, isPrivate: flag === 'p' } : { tableName, isPrivate: false }
}

/** The inverse of {@link encodeRollResult}, or null if the payload is malformed. */
export function decodeRollResult(payload: string): { tableName: string; rolls: number[] } | null {
  const parts = payload.split('|')
  const tableName = parts[0]
  if (tableName === undefined || tableName.length === 0 || parts.length < 2) return null
  const rolls = parts.slice(1).map(Number)
  if (rolls.some((n) => !Number.isInteger(n) || n < 1 || n > 20)) return null
  return { tableName, rolls }
}
