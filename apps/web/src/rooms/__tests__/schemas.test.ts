import { describe, expect, test } from 'bun:test'
import { dumpRoom, loadRoom, migrateRoom } from 'srdtown/worker/rooms'
import { table } from '../game/__tests__/harness'
import { ACCOUNT_ROOM, GAME_ROOM } from '../schemas'
import { bunSql } from './bunSql'

/**
 * The nightly backup and an admin's restore (`../../worker/room.ts`) run the
 * kit's `dumpRoom` and `loadRoom` over these schemas: each must stay one the
 * kit can dump (plain tables, no triggers or virtual tables).
 */
describe('room schemas under the kit’s dump', () => {
  test.each([
    ['ACCOUNT_ROOM', ACCOUNT_ROOM],
    ['GAME_ROOM', GAME_ROOM],
  ] as const)('%s dumps at its latest schema', (_, steps) => {
    const sql = bunSql()
    migrateRoom(sql, steps)
    const dump = dumpRoom(sql)
    expect(dump.schema).toBe(steps.length)
    expect(Object.keys(dump.tables).length).toBeGreaterThan(0)
  })

  test('a Game with a roster comes back whole in a fresh room', () => {
    const { sql } = table()
    const dump = dumpRoom(sql)
    const fresh = bunSql()
    migrateRoom(fresh, GAME_ROOM)
    loadRoom(fresh, dump)
    expect(dumpRoom(fresh)).toEqual(dump)
    expect(Object.values(dump.tables).some((rows) => rows.length > 0)).toBe(true)
  })
})
