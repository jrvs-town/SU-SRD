import { describe, expect, test } from 'bun:test'
import { downtimeClaimOpId, downtimeStepOpId } from 'game-domain/ops/downtimeStep'
import { CRAFT_STEP_NAME, downtimeStepNames } from 'game-domain/rules/downtime'
import { migrateRoom as migrate } from 'srdtown/worker/rooms'
import { bunSql } from '../../__tests__/bunSql'
import {
  AT,
  bodies,
  op,
  PLAYER,
  parcel,
  STRANGER,
  stubApplyOp,
  table,
} from '../../game/__tests__/harness'
import type { GameRoomLogic } from '../../game/gameRoomLogic'
import type { UnitHome } from '../../handoff'
import { handOff } from '../../handoff'
import { ACCOUNT_ROOM } from '../../schemas'
import { AccountRoomLogic } from '../accountRoomLogic'
import { seedShelf } from './seedShelf'

let ids = 0

/** `PLAYER`'s room, holding pilot p1 boarded in mech m1 on their solo seat. */
function shelf() {
  const sql = bunSql()
  migrate(sql, ACCOUNT_ROOM)
  const room = new AccountRoomLogic(sql, { applyOp: stubApplyOp, newId: () => `a-${++ids}` })
  seedShelf(
    room,
    {
      owner: PLAYER,
      name: 'Player',
      units: [
        { kind: 'pilot', id: 'p1', body: bodies.pilot('p1') as Record<string, unknown> },
        { kind: 'mech', id: 'm1', body: bodies.mech('m1') as Record<string, unknown> },
      ],
      links: [
        {
          type: 'mech-to-pilot',
          from: { type: 'mech', id: 'm1' },
          to: { type: 'pilot', id: 'p1' },
        },
      ],
      seats: [{ pilotId: 'p1', mount: { kind: 'boarded', mechId: 'm1' }, range: 'Far' }],
      records: [{ table: 'patterns', id: 'pat1', body: { name: 'Pattern' } }],
    },
    AT
  )
  return { room, sql }
}

function seatOf(sql: ReturnType<typeof bunSql>, pilotId: string) {
  const row = sql.exec<{ mount: string; range_band: string }>(
    'select * from seats where pilot_id = ?',
    pilotId
  )[0]
  return row === undefined ? null : { mount: JSON.parse(row.mount), range: row.range_band }
}

function accountHome(room: AccountRoomLogic): UnitHome {
  const t = room.transit
  return {
    offer: (args) => t.offer(args),
    accept: (parcel, actor, at) => t.accept(parcel, actor, at),
    release: (leaseId) => t.release(leaseId),
    cancel: (leaseId) => t.cancel(leaseId),
    refuseLease: (leaseId, at) => t.refuseLease(leaseId, at),
  }
}

function gameHome(room: GameRoomLogic): UnitHome {
  const t = room.transit
  return {
    offer: (args) => t.offer(args),
    accept: (parcel, actor, at) => t.accept(parcel, actor, at),
    release: (leaseId) => t.release(leaseId),
    cancel: (leaseId) => t.cancel(leaseId),
    refuseLease: (leaseId, at) => t.refuseLease(leaseId, at),
  }
}

const toG1 = { kind: 'game', gameId: 'g1' } as const

describe('the Shelf is its player’s', () => {
  test('a stranger reads nothing and writes nothing', () => {
    const { room } = shelf()
    expect(room.shelf.list(STRANGER)).toEqual([])
    expect(room.shelf.records(STRANGER, 'patterns')).toEqual([])
    expect(room.shelf.submit.bind(room.shelf, STRANGER, [op('p1', { currentHP: 1 })])).toThrow(
      /not your Training Bay/
    )
    expect(room.shelf.list(PLAYER).map((u) => u.id)).toEqual(['m1', 'p1'])
  })

  test('a batch applies all or none, and a replayed op lands once', () => {
    const { room } = shelf()
    const first = op('p1', { currentHP: 3 })
    expect(room.shelf.submit(PLAYER, [first])).toEqual({
      ok: true,
      applied: [{ id: first.id, seq: 1 }],
      fresh: [first.id],
    })
    expect(room.shelf.submit(PLAYER, [first])).toEqual({
      ok: true,
      applied: [{ id: first.id, seq: 1 }],
      fresh: [],
    })
    const refused = room.shelf.submit(PLAYER, [op('m1', { name: 'X' }), op('p1', { invalid: 1 })])
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect(room.shelf.store.unit('m1')?.headSeq).toBe(0)
    expect(room.shelf.history(PLAYER, 'p1').map((o) => o.id)).toEqual([first.id])
  })

  test('deleting the boarded mech leaves the solo pilot on foot', () => {
    const { room, sql } = shelf()
    room.shelf.remove(PLAYER, 'm1')
    expect(seatOf(sql, 'p1')?.mount).toEqual({ kind: 'foot' })
    expect(room.shelf.links(PLAYER)).toEqual([])
  })

  test('a link to something not on the Shelf is refused', () => {
    const { room } = shelf()
    room.shelf.create(PLAYER, { id: 'm2', kind: 'mech', body: bodies.mech('m2'), at: AT })
    room.shelf.drawLink(PLAYER, {
      type: 'mech-to-pilot',
      from: { type: 'mech', id: 'm2' },
      to: { type: 'pilot', id: 'p1' },
    })
    expect(room.shelf.links(PLAYER).map((l) => l.from.id)).toEqual(['m2'])
    expect(() =>
      room.shelf.drawLink(PLAYER, {
        type: 'mech-to-pilot',
        from: { type: 'mech', id: 'm2' },
        to: { type: 'pilot', id: 'elsewhere' },
      })
    ).toThrow(/different places/)
  })
})

describe('solo crawler crew', () => {
  test('its player crews a bay the crawler has, and gives it back', () => {
    const { room } = shelf()
    const body = { ...bodies.crawler('c1'), crawlerBays: [{ bayRef: 'med-bay' }] }
    room.shelf.create(PLAYER, { id: 'c1', kind: 'crawler', body, at: AT })
    room.shelf.create(PLAYER, { id: 'n1', kind: 'npc', body: bodies.npc('n1'), at: AT })
    const crew = {
      type: 'npc-to-crawler' as const,
      from: { type: 'npc' as const, id: 'n1' },
      to: { type: 'crawler' as const, id: 'c1' },
      slot: { kind: 'bay' as const, bayRef: 'med-bay' },
    }
    expect(() => room.shelf.drawLink(STRANGER, crew)).toThrow(/not your Training Bay/)
    expect(() =>
      room.shelf.drawLink(PLAYER, { ...crew, slot: { kind: 'bay', bayRef: 'no-such-bay' } })
    ).toThrow('no such crew slot')
    expect(() => room.shelf.drawLink(PLAYER, { ...crew, slot: undefined })).toThrow(
      'names crew slot'
    )
    room.shelf.drawLink(PLAYER, crew)
    expect(room.shelf.links(PLAYER).filter((l) => l.type === 'npc-to-crawler')).toHaveLength(1)
    room.shelf.removeLink(PLAYER, crew)
    expect(room.shelf.links(PLAYER).filter((l) => l.type === 'npc-to-crawler')).toHaveLength(0)
  })
})

describe('what the Shelf refuses', () => {
  test('a mismatched link, a second kind under one id, and a move off to nowhere', () => {
    const { room } = shelf()
    expect(() =>
      room.shelf.drawLink(PLAYER, {
        type: 'mech-to-pilot',
        from: { type: 'pilot', id: 'p1' },
        to: { type: 'mech', id: 'm1' },
      })
    ).toThrow('cannot join')
    expect(() =>
      room.shelf.create(PLAYER, { id: 'p1', kind: 'mech', body: bodies.mech('p1'), at: AT })
    ).toThrow('already a pilot')
    room.shelf.create(PLAYER, { id: 'p1', kind: 'pilot', body: bodies.pilot('p1'), at: AT })
    expect(() =>
      room.transit.offer({
        leaseId: 'L-home',
        unitId: 'p1',
        actor: PLAYER,
        to: { kind: 'account', userId: STRANGER } as never,
        at: AT,
      })
    ).toThrow('into a Game')
    expect(room.transit.refuseLease('L-new', AT)).toBe('refused')
    expect(room.transit.refuseLease('L-new', AT)).toBe('refused')
  })
})

describe('moving between the Shelf and a Game', () => {
  test('the mech goes first and keeps the solo seat boarded; the pilot follows and sits aboard', async () => {
    const { room, sql } = shelf()
    const game = table('g1').room
    const move = (leaseId: string, unitId: string) =>
      handOff(accountHome(room), gameHome(game), {
        leaseId,
        unitId,
        actor: PLAYER,
        to: toG1,
        at: AT,
      })

    await move('L1', 'm1')
    expect(seatOf(sql, 'p1')?.mount).toEqual({ kind: 'boarded', mechId: 'm1' })
    await move('L2', 'p1')

    expect(room.shelf.list(PLAYER)).toEqual([])
    expect(seatOf(sql, 'p1')).toBeNull()
    expect(game.play.seat('p1')).toMatchObject({
      mount: { kind: 'boarded', mechId: 'm1' },
      range: 'Far',
    })
  })

  test('only the player moves it, and a Game that refuses leaves it on the Shelf, writable', async () => {
    const { room } = shelf()
    const game = table('g1').room
    const move = (actor: string) =>
      handOff(accountHome(room), gameHome(game), {
        leaseId: `L-${actor}`,
        unitId: 'p1',
        actor,
        to: toG1,
        at: AT,
      })
    await expect(move(STRANGER)).rejects.toThrow(/not your Training Bay/)
    game.units.create(PLAYER, { id: 'p1', kind: 'pilot', body: bodies.pilot('p1'), at: AT })
    await expect(move(PLAYER)).rejects.toThrow(/already in this Game/)
    expect(room.shelf.store.unit('p1')?.leaseId).toBeNull()
    expect(room.shelf.submit(PLAYER, [op('p1', { currentHP: 2 })])).toMatchObject({ ok: true })
  })

  test('a unit comes back from a Game with its history', async () => {
    const { room } = shelf()
    const game = table('g1').room
    await handOff(accountHome(room), gameHome(game), {
      leaseId: 'L1',
      unitId: 'p1',
      actor: PLAYER,
      to: toG1,
      at: AT,
    })
    game.units.submit(PLAYER, [op('p1', { currentHP: 2 })])
    await handOff(gameHome(game), accountHome(room), {
      leaseId: 'L2',
      unitId: 'p1',
      actor: PLAYER,
      to: { kind: 'account', userId: PLAYER },
      at: AT,
    })
    expect(room.shelf.store.unit('p1')).toMatchObject({ ownerId: PLAYER, headSeq: 1 })
    expect(room.shelf.history(PLAYER, 'p1')).toHaveLength(1)
    expect(game.units.list(PLAYER).some((u) => u.id === 'p1')).toBe(false)
  })
})

describe('a unit handed to the Shelf', () => {
  test('is refused when it is somebody else’s build, or is already here', () => {
    const { room } = shelf()
    expect(() =>
      room.transit.accept(parcel(STRANGER, 'pilot', 'p9', bodies.pilot('p9')), PLAYER, AT)
    ).toThrow('You can only move your own build')
    expect(() =>
      room.transit.accept(parcel(PLAYER, 'pilot', 'p1', bodies.pilot('p1')), PLAYER, AT)
    ).toThrow('That is already in your Training Bay')
    expect(
      room.shelf
        .list(PLAYER)
        .map((u) => u.id)
        .sort()
    ).toEqual(['m1', 'p1'])
  })

  test('a pilot comes home assigned to the mech that is here, and sits where the Game left them', () => {
    const { room, sql } = shelf()
    const home = {
      ...parcel(PLAYER, 'pilot', 'p2', bodies.pilot('p2')),
      links: [
        // Its mech is on the Shelf: the assignment comes with it.
        {
          type: 'mech-to-pilot' as const,
          from: { type: 'mech' as const, id: 'm1' },
          to: { type: 'pilot' as const, id: 'p2' },
        },
        // The other end stayed in the Game: nothing to draw.
        {
          type: 'mech-to-pilot' as const,
          from: { type: 'mech' as const, id: 'm-elsewhere' },
          to: { type: 'pilot' as const, id: 'p2' },
        },
      ],
      seat: {
        mount: { kind: 'boarded' as const, mechId: 'm1' },
        range: 'Close',
        activeEffects: ['smoke'],
        ejected: false,
      },
    }
    room.transit.accept(home, PLAYER, AT)
    expect(
      room.shelf
        .links(PLAYER)
        .filter((l) => l.to.id === 'p2')
        .map((l) => l.from.id)
    ).toEqual(['m1'])
    expect(seatOf(sql, 'p2')).toEqual({ mount: { kind: 'boarded', mechId: 'm1' }, range: 'Close' })
    // The same lease again changes nothing.
    room.transit.accept(home, PLAYER, AT + 1)
    expect(room.shelf.list(PLAYER).filter((u) => u.id === 'p2')).toHaveLength(1)
  })
})

describe('the solo table’s salvage area', () => {
  const yard = { name: 'Scrapyard', techLevel: 2, supply: 2 }

  test('its player sets it and spends its Supply one roll at a time', () => {
    const { room } = shelf()
    room.soloArea.set(PLAYER, { ...yard, name: '  Scrapyard ' }, AT)
    expect(room.soloArea.here(PLAYER)).toEqual(yard)
    expect(room.soloArea.here(STRANGER)).toBeNull()
    expect(room.soloArea.spend(PLAYER, 'p1', AT)).toEqual({ techLevel: 2, supply: 1 })
    expect(room.soloArea.spend(PLAYER, 'p1', AT)).toEqual({ techLevel: 2, supply: 0 })
    expect(() => room.soloArea.spend(PLAYER, 'p1', AT)).toThrow('This area is picked clean')
    room.soloArea.set(PLAYER, null, AT)
    expect(room.soloArea.here(PLAYER)).toBeNull()
    expect(() => room.soloArea.spend(PLAYER, 'p1', AT)).toThrow('There is no area to salvage here')
  })

  test('refuses anyone else, a mech’s roll, and an area out of range', () => {
    const { room } = shelf()
    expect(() => room.soloArea.set(STRANGER, yard, AT)).toThrow()
    expect(() => room.soloArea.set(PLAYER, { ...yard, techLevel: 9 }, AT)).toThrow('Tech Level')
    room.soloArea.set(PLAYER, yard, AT)
    expect(() => room.soloArea.spend(PLAYER, 'm1', AT)).toThrow('That is not a Pilot')
    expect(() => room.soloArea.spend(STRANGER, 'p1', AT)).toThrow()
  })
})

describe('the solo table’s seats and Downtime', () => {
  test('every Shelf pilot has a seat its player plays, and a seat boarded off the Shelf is on foot', () => {
    const { room } = shelf()
    expect(room.solo.soloSeats(PLAYER)).toMatchObject([
      { pilotId: 'p1', mount: { kind: 'boarded', mechId: 'm1' }, range: 'Far', downtime: null },
    ])
    expect(room.solo.soloSeats(STRANGER)).toEqual([])
    room.solo.setRange(PLAYER, 'p1', 'Long', AT)
    room.solo.toggleEffect(PLAYER, 'p1', 'smoke', AT)
    expect(room.solo.soloSeats(PLAYER)[0]).toMatchObject({
      range: 'Long',
      activeEffects: ['smoke'],
    })
    expect(() => room.solo.board(PLAYER, 'p1', 'p1', AT)).toThrow('That is not a Mech')
    expect(() => room.solo.eject(STRANGER, 'p1', AT)).toThrow()
    room.shelf.store.rows("delete from units where id = 'm1'")
    expect(room.solo.soloSeats(PLAYER)[0]?.mount).toEqual({ kind: 'foot' })
  })

  test('its player runs a pilot’s Downtime, its steps read back off their ops', () => {
    const { room } = shelf()
    expect(() => room.solo.advanceDowntime(PLAYER, 'p1')).toThrow('Downtime is not running')
    // True only for the press that began it: the usage signal counts that one.
    expect(room.solo.beginDowntime(PLAYER, 'p1', AT)).toBe(true)
    expect(room.solo.beginDowntime(PLAYER, 'p1', AT + 1)).toBe(false)
    room.shelf.submit(PLAYER, [
      op('p1', {}, { id: downtimeStepOpId(String(AT), 'p1', 0), source: 'downtime' }),
    ])
    room.solo.advanceDowntime(PLAYER, 'p1')
    expect(room.solo.soloSeats(PLAYER)[0]?.downtime).toEqual({
      runId: String(AT),
      stepIndex: 1,
      startedAt: AT,
      upkeepSpent: false,
      doneSteps: [0],
    })
    // The seat keeps what was played on it.
    expect(room.solo.soloSeats(PLAYER)[0]?.range).toBe('Far')
    room.solo.endDowntime(PLAYER, 'p1')
    expect(room.solo.soloSeats(PLAYER)[0]?.downtime).toBeNull()
  })

  test('a solo Downtime processes its Nanites once; a seat that claimed them under the old flag is done', () => {
    const { room } = shelf()
    room.shelf.create(PLAYER, { id: 'c1', kind: 'crawler', body: bodies.crawler('c1'), at: AT })
    const craft = downtimeStepNames().indexOf(CRAFT_STEP_NAME)
    room.solo.beginDowntime(PLAYER, 'p1', AT)
    room.solo.setDowntimeStep(PLAYER, 'p1', craft)
    room.shelf.store.rows(
      'update seats set downtime_state = ? where pilot_id = ?',
      JSON.stringify({ runId: String(AT), stepIndex: craft, startedAt: AT, nanitesSpent: true }),
      'p1'
    )
    const processed = op(
      'c1',
      { scrapPool: {} },
      { id: downtimeClaimOpId(String(AT), 'nanites'), baseSeq: null }
    )
    expect(() => room.solo.claim(PLAYER, 'p1', 'nanites', { ...processed, unitId: 'm1' })).toThrow(
      'not a crawler'
    )
    // Claimed before claims were ops: done, and still done after a step move.
    room.solo.setDowntimeStep(PLAYER, 'p1', craft + 1)
    room.solo.setDowntimeStep(PLAYER, 'p1', craft)
    expect(room.solo.claim(PLAYER, 'p1', 'nanites', processed)).toBe(false)
    expect(room.solo.soloSeats(PLAYER)[0]?.downtime?.upkeepSpent).toBe(false)
    // A fresh Downtime claims them by its op, once.
    room.solo.endDowntime(PLAYER, 'p1')
    room.solo.beginDowntime(PLAYER, 'p1', AT + 1)
    room.solo.setDowntimeStep(PLAYER, 'p1', craft)
    const next = { ...processed, id: downtimeClaimOpId(String(AT + 1), 'nanites') }
    expect(room.solo.claim(PLAYER, 'p1', 'nanites', next)).toBe(true)
    expect(room.solo.claim(PLAYER, 'p1', 'nanites', next)).toBe(false)
  })

  // r6 D1 (LG6-12): solo, the player's own press moves their Scrap into their crawler.
  test('a solo Tally Salvage moves the pilot’s carried Scrap into the crawler once', () => {
    const { room } = shelf()
    room.shelf.create(PLAYER, { id: 'c1', kind: 'crawler', body: bodies.crawler('c1'), at: AT })
    room.shelf.submit(PLAYER, [
      op('p1', { genericInventory: [{ id: 'a', name: 'Tech 1 Scrap', slotCost: 3, qty: 4 }] }),
    ])
    room.solo.beginDowntime(PLAYER, 'p1', AT)
    const args = { pilotId: 'p1', mechId: null, crawlerId: 'c1' }
    expect(room.solo.moveScrap(PLAYER, args, AT)).toEqual({ 1: 4 })
    expect(room.shelf.store.unit('c1')?.body).toMatchObject({ scrapPool: { tl1: 4 } })
    expect(room.solo.moveScrap(PLAYER, args, AT)).toBeNull()
    expect(room.solo.soloSeats(PLAYER)[0]?.downtime?.doneSteps).toEqual([0])
  })
})

describe('the player’s profile and export', () => {
  test('a name and avatar override, cleared by a blank, kept when left out; nobody else’s', () => {
    const { room } = shelf()
    const { shelf: s } = room
    expect(s.profile(PLAYER)).toEqual({ displayName: 'Player', avatarUrl: null })
    s.setProfile(PLAYER, { displayName: '  Rosa  ', avatarUrl: 'https://cdn/a.png' })
    expect(s.profile(PLAYER)).toEqual({ displayName: 'Rosa', avatarUrl: 'https://cdn/a.png' })
    s.setProfile(PLAYER, { displayName: '   ' })
    expect(s.profile(PLAYER)).toEqual({ displayName: null, avatarUrl: 'https://cdn/a.png' })
    expect(s.profile(STRANGER)).toBeNull()
    expect(() => s.setProfile(STRANGER, { displayName: 'Mine now' })).toThrow(
      'That is not your Training Bay'
    )
  })

  test('the export is what the player owns here, a crawler left out; the totals count it', () => {
    const { room } = shelf()
    room.shelf.create(PLAYER, {
      id: 'c1',
      kind: 'crawler',
      body: bodies.crawler('c1'),
      at: AT,
    })
    const mine = room.shelf.exportFor(PLAYER)
    expect(mine?.pilots.map((b) => b.id)).toEqual(['p1'])
    expect(mine?.mechs.map((b) => b.id)).toEqual(['m1'])
    expect(mine?.npcs).toEqual([])
    expect(mine?.mechPatterns).toEqual([{ name: 'Pattern', id: 'pat1' }])
    expect(room.shelf.exportFor(STRANGER)).toBeNull()
    expect(room.shelf.totals()).toEqual({ pilots: 1, mechs: 1, crawlers: 1, npcs: 0, patterns: 1 })
  })
})
