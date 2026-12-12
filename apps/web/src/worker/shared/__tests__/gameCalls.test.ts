import { describe, expect, test } from 'bun:test'
import { BOT_RELAY_POST_ROLL_PATH, relayUrl } from 'game-domain/botWire'
import { applyOp } from 'game-domain/ops/applyOp'
import { migrateRoom as migrate } from 'srdtown/worker/rooms'
import { pilotFixture } from '../../../components/__tests__/fixtures'
import { bunSql } from '../../../rooms/__tests__/bunSql'
import type { GameActName } from '../../../rooms/game/acts'
import { runAct } from '../../../rooms/game/acts'
import { GameRoomLogic } from '../../../rooms/game/gameRoomLogic'
import { gamePublished } from '../../../rooms/publish'
import { RoomRefusal } from '../../../rooms/refusal'
import { GAME_ROOM } from '../../../rooms/schemas'
import type { GameRoomStub } from '../../roomStubs'
import type { CallDeps } from '../gameCalls'
import { gameCall } from '../gameCalls'
import { invitePreview } from '../games'
import { RoomPublisher } from '../roomRows'
import { signedIn, testDb } from './d1'

/**
 * The Games calls over real Game room logic and the shared database in
 * memory: each room a `GameRoomLogic`, its shared rows written as the
 * Durable Object's publisher writes them.
 */

const ORG = { discordId: 'd-org', accountId: 'a-org' }
const PLAYER = { discordId: 'd-player', accountId: 'a-player' }

function world(over: Partial<CallDeps> = {}) {
  const db = testDb()
  signedIn(
    db,
    { accountId: 'a-org', discordId: 'd-org', name: 'org' },
    { accountId: 'a-player', discordId: 'd-player', name: 'Rosa' }
  )
  const games = new Map<string, GameRoomStub>()
  let ids = 0
  const game = (gameId: string): GameRoomStub => {
    const known = games.get(gameId)
    if (known !== undefined) return known
    const sql = bunSql()
    migrate(sql, GAME_ROOM)
    const logic = new GameRoomLogic(sql, { applyOp })
    const publisher = new RoomPublisher(db, `game:${gameId}`, null, () =>
      gamePublished(logic.store, gameId)
    )
    const stub = {
      act: async (actor: string, name: GameActName, args: never) =>
        runAct({ room: logic, actor, gameId, at: Date.now() }, name, args),
      republish: () => publisher.republish(),
      // The room's own disband also delivers each unit home; here it only ends the Game.
      disband: async (actor: string, opts?: { dropTemplateUnits?: boolean }) => {
        try {
          logic.roster.disband(actor, Date.now(), opts)
          return { ok: true, value: null }
        } catch (error) {
          if (error instanceof RoomRefusal) return { ok: false, refusal: error.message }
          throw error
        }
      },
    } as unknown as GameRoomStub
    games.set(gameId, stub)
    return stub
  }
  /** The Games each account room noted, by Discord id. */
  const noted = new Map<string, Set<string>>()
  const notesOf = (discordId: string) => {
    const known = noted.get(discordId) ?? new Set<string>()
    noted.set(discordId, known)
    return known
  }
  const deps: CallDeps = {
    db,
    game,
    // The Organizer named themself `Org`; the player shows Discord's name.
    account: (discordId: string) =>
      ({
        unit: async () => null,
        profile: async (actor: string) =>
          actor === discordId && actor === ORG.discordId
            ? { displayName: 'Org', avatarUrl: null }
            : null,
        joinedGame: async (gameId: string) => {
          notesOf(discordId).add(gameId)
        },
        leftGame: async (gameId: string) => {
          notesOf(discordId).delete(gameId)
        },
      }) as never,
    bot: undefined,
    newId: () => `id-${++ids}`,
    ...over,
  }
  const call = async (
    name: string,
    args: object,
    who: typeof ORG | null = ORG
  ): Promise<unknown> => {
    const answer = await gameCall(name, args, who, deps)
    if (answer === null || !answer.ok) throw new Error(JSON.stringify(answer))
    return answer.value
  }
  return { db, deps, call, game, notesOf }
}

describe('the Games calls', () => {
  test('games.liveSessions names the caller’s Games with a session running, and no others (r2 I1)', async () => {
    const { call, game } = world()
    const quiet = (await call('games.create', { name: 'Quiet' })) as string
    const live = (await call('games.create', { name: 'Rust Choir' })) as string
    expect(await call('games.liveSessions', {})).toEqual([])
    await game(live).act(ORG.discordId, 'session.start', {} as never)
    expect(await call('games.liveSessions', {})).toEqual([
      { gameId: live, name: 'Rust Choir', startedAt: expect.any(Number) },
    ])
    // Somebody who is in neither Game hears of none.
    expect(await call('games.liveSessions', {}, PLAYER)).toEqual([])
    // Whose door it is (r3 H3): a player's one pilot there is their seat; a Mediator's is Mediate.
    const code = (await call('invites.link', { gameId: live })) as string
    await call('invites.redeem', { code }, PLAYER)
    await game(live).act(PLAYER.discordId, 'createUnit', {
      id: 'p1',
      kind: 'pilot',
      body: pilotFixture({ id: 'p1', name: 'Brick' }),
    } as never)
    expect(await call('games.liveSessions', {}, PLAYER)).toEqual([
      { gameId: live, name: 'Rust Choir', startedAt: expect.any(Number), pilotId: 'p1' },
    ])
    await call('games.setMediator', { gameId: live, userId: ORG.discordId, mediator: true })
    expect(await call('games.liveSessions', {})).toEqual([
      { gameId: live, name: 'Rust Choir', startedAt: expect.any(Number), mediator: true },
    ])
    expect(quiet).not.toBe(live)
  })

  test('a new Game is listed, its invite joins a player, and its roster names them', async () => {
    const { call, deps, game } = world()
    const gameId = (await call('games.create', { name: ' Tenacity ' })) as string
    expect(await call('games.listMine', {})).toEqual([
      expect.objectContaining({ _id: gameId, name: 'Tenacity', organizer: true, memberCount: 1 }),
    ])
    const code = (await call('invites.link', { gameId })) as string
    expect(await invitePreview(deps.db, code.toLowerCase())).toEqual({
      gameName: 'Tenacity',
      mediatedBy: null,
    })
    expect(await call('invites.redeem', { code }, PLAYER)).toEqual({ kind: 'joined', gameId })
    expect(await call('games.listMine', {}, PLAYER)).toEqual([
      expect.objectContaining({ _id: gameId, organizer: false }),
    ])
    const members = await game(gameId).act('d-org', 'members', undefined as never)
    if (!members.ok) throw new Error(members.refusal)
    expect(members.value.map((m) => [m.userId, m.displayName])).toEqual([
      ['d-org', 'Org'],
      ['d-player', 'Rosa'],
    ])
    await call('games.setMediator', { gameId, userId: 'd-player', mediator: true })
    expect(await call('games.get', { gameId }, PLAYER)).toMatchObject({ mediator: true })
    const reset = await gameCall('invites.reset', { gameId }, PLAYER, deps)
    expect(reset).toEqual({ ok: false, refusal: 'Only the Organiser can do that' })
  })

  test('the Organiser renames and describes a Game; its invite then says so (MD-12)', async () => {
    const { call, deps } = world()
    const gameId = (await call('games.create', { name: 'Tenacity' })) as string
    const code = (await call('invites.link', { gameId })) as string
    await call('invites.redeem', { code }, PLAYER)
    await call('games.update', { gameId, name: 'Rust Coast', description: 'A long haul north.' })
    expect(await call('games.get', { gameId }, PLAYER)).toMatchObject({
      name: 'Rust Coast',
      description: 'A long haul north.',
    })
    expect(await invitePreview(deps.db, code)).toEqual({
      gameName: 'Rust Coast',
      mediatedBy: null,
      description: 'A long haul north.',
    })
    expect(await gameCall('games.update', { gameId, name: 'Mine' }, PLAYER, deps)).toEqual({
      ok: false,
      refusal: 'Only the Organiser can do that',
    })
  })

  test('the plan is kept for the table runner and refused to a player (MD-14)', async () => {
    const { call, deps } = world()
    const gameId = (await call('games.create', { name: 'Tenacity' })) as string
    const code = (await call('invites.link', { gameId })) as string
    await call('invites.redeem', { code }, PLAYER)
    const plan = {
      schemaVersion: 1,
      notes: 'Glass Wastes',
      sessions: [{ id: 's1', date: '2026-12-01', note: 'Ambush' }],
    }
    await call('plan.set', { gameId, plan })
    expect(await call('plan.get', { gameId })).toEqual(plan)
    expect((await gameCall('plan.get', { gameId }, PLAYER, deps))?.ok).toBe(false)
    // A member who never ran the table has no notes of their own to read back (MD4-17).
    expect(await gameCall('plan.mine', { gameId }, PLAYER, deps)).toEqual({ ok: true, value: null })
    expect(await call('plan.mine', { gameId })).toEqual({
      notes: 'Glass Wastes',
      sessions: [{ date: '2026-12-01', note: 'Ambush' }],
    })
    // What is not a plan is refused before it reaches the room.
    expect(await gameCall('plan.set', { gameId, plan: { notes: 1 } }, ORG, deps)).toEqual({
      ok: false,
      refusal: 'Not what that call takes',
    })
  })

  test('a creator who said they will be the Mediator is, as the Game starts', async () => {
    const { call } = world()
    const mine = (await call('games.create', { name: 'Tenacity', mediator: true })) as string
    expect(await call('games.get', { gameId: mine })).toMatchObject({
      organizer: true,
      mediator: true,
    })
    const theirs = (await call('games.create', { name: 'Eldridge', mediator: false })) as string
    expect(await call('games.get', { gameId: theirs })).toMatchObject({
      organizer: true,
      mediator: false,
    })
  })

  test('a roster’s names are read from each account, never from the Game', async () => {
    const { call, db } = world()
    const gameId = (await call('games.create', { name: 'Eldridge' })) as string
    await call(
      'invites.redeem',
      { code: (await call('invites.link', { gameId })) as string },
      PLAYER
    )
    // A profile name outranks Discord's; Discord's is read as it is now.
    expect(await call('games.names', { gameId }, PLAYER)).toEqual({
      'd-org': 'Org',
      'd-player': 'Rosa',
    })
    await db.prepare("update accounts set name = 'Rosa B' where discord_id = 'd-player'").run()
    expect(await call('games.names', { gameId })).toEqual({ 'd-org': 'Org', 'd-player': 'Rosa B' })
    // Someone outside the Game reads nothing.
    const outsider = { discordId: 'd-out', accountId: 'a-out' }
    expect(await call('games.names', { gameId }, outsider)).toEqual({})
  })

  test('each account room notes the Games its player starts or joins, and not a refused start', async () => {
    const { call, deps, notesOf } = world()
    const gameId = (await call('games.create', { name: 'Tenacity' })) as string
    const fromTemplate = (await call('templates.createGame', {
      templateId: 'starter-set',
    })) as string
    await call('invites.redeem', { code: await call('invites.link', { gameId }) }, PLAYER)
    expect(await gameCall('games.create', { name: ' ' }, ORG, deps)).toMatchObject({ ok: false })
    expect([...notesOf(ORG.discordId)]).toEqual([gameId, fromTemplate])
    expect([...notesOf(PLAYER.discordId)]).toEqual([gameId])
  })

  test('a Game from the Starter Set lists its crew unassigned, aboard its crawler', async () => {
    const w = world()
    const templates = (await w.call('templates.list', {}, null)) as { id: string }[]
    const gameId = (await w.call('templates.createGame', {
      templateId: templates[0]?.id,
    })) as string
    const listed = await listing(w, gameId)
    expect(listed.pilots).toHaveLength(6)
    expect(listed.pilots.every((p) => p.ownerId === null)).toBe(true)
    expect(listed.primaryCrawlerId).toBe(listed.crawlers[0]?._id as string)
    expect(listed.softLinks.filter((l) => l.type === 'pilot-to-crawler')).toHaveLength(6)
    expect(await listing(w, gameId, PLAYER.discordId)).toMatchObject({ pilots: [] })
  })

  test('signed out, only the preview and the templates answer; an unknown call is none', async () => {
    const { deps } = world()
    expect(await gameCall('games.listMine', {}, null, deps)).toEqual({
      ok: false,
      refusal: 'Sign in first',
    })
    expect(await gameCall('games.nope', {}, ORG, deps)).toBeNull()
    expect(await gameCall('invites.redeem', { code: 'NOPE' }, ORG, deps)).toEqual({
      ok: false,
      refusal: 'That invite link is not valid',
    })
  })

  test('args a call does not take are refused before any room hears them', async () => {
    const { deps } = world()
    const refused = { ok: false as const, refusal: 'Not what that call takes' }
    expect(await gameCall('invites.redeem', { code: 7 }, ORG, deps)).toEqual(refused)
    expect(await gameCall('games.create', { name: ['Tenacity'] }, ORG, deps)).toEqual(refused)
    expect(await gameCall('games.get', null, ORG, deps)).toEqual(refused)
    expect(await gameCall('games.create', { name: 'x'.repeat(81) }, ORG, deps)).toEqual({
      ok: false,
      refusal: 'A Game’s name is at most 80 characters',
    })
  })
})

/** What the Game's room shows `actor` of its units, links and primary crawler, as its snapshot carries them. */
async function listing(w: ReturnType<typeof world>, gameId: string, actor = 'd-org') {
  const room = w.game(gameId)
  const [units, links, read] = await Promise.all(
    (['units', 'links', 'read'] as const).map((name) => room.act(actor, name, undefined as never))
  )
  const value = <T>(answer: unknown) => (answer as { ok: boolean; value: T }).value
  const listed =
    value<{ id: string; kind: string; ownerId: string | null; body: Record<string, unknown> }[]>(
      units
    ) ?? []
  return {
    pilots: listed
      .filter((u) => u.kind === 'pilot')
      .map((u) => ({ _id: u.id, ownerId: u.ownerId, body: u.body })),
    crawlers: listed.filter((u) => u.kind === 'crawler').map((u) => ({ _id: u.id })),
    softLinks: value<{ type: string }[]>(links) ?? [],
    primaryCrawlerId: value<{ primaryCrawlerId: string | null } | null>(read)?.primaryCrawlerId,
  }
}

/** A Starter Set Game the Organiser runs, with the player joined. */
async function starterGame(w: ReturnType<typeof world>) {
  const gameId = (await w.call('templates.createGame', { templateId: 'starter-set' })) as string
  await w.call('invites.redeem', { code: await w.call('invites.link', { gameId }) }, PLAYER)
  return { gameId, listed: await listing(w, gameId) }
}

describe('who holds what in a Game', () => {
  test('assign, reassign, unassign and remove a unit; the primary crawler; ending the Game', async () => {
    const w = world()
    const { gameId, listed } = await starterGame(w)
    const [pilot, other] = listed.pilots
    const crawler = listed.crawlers[0]?._id as string
    const ownerOf = async (id: string | undefined) =>
      (await listing(w, gameId)).pilots.find((p) => p._id === id)?.ownerId
    await w.call('ownership.assign', { gameId, entityId: pilot?._id })
    expect(await ownerOf(pilot?._id)).toBe('d-org')
    await w.call('ownership.unassign', { gameId, entityId: pilot?._id })
    expect(await ownerOf(pilot?._id)).toBeNull()
    await w.call('ownership.assign', { gameId, entityId: other?._id, userId: 'd-player' })
    expect(await ownerOf(other?._id)).toBe('d-player')
    await w.call('ownership.assign', { gameId, entityId: pilot?._id })
    expect(await w.call('entities.remove', { gameId, entityId: pilot?._id })).toBeNull()
    expect(await ownerOf(pilot?._id)).toBeUndefined()
    expect(await w.call('games.setPrimaryCrawler', { gameId, crawlerId: crawler })).toBeNull()
    expect(await w.call('entities.removeCrawler', { gameId, crawlerId: crawler })).toBeNull()
    expect(await listing(w, gameId)).toMatchObject({ crawlers: [] })
    expect(await w.call('invites.reset', { gameId })).toEqual(expect.any(String))
    expect(await gameCall('games.destroy', { gameId }, PLAYER, w.deps)).toEqual({
      ok: false,
      refusal: expect.any(String),
    })
    expect(await w.call('games.destroy', { gameId })).toBeNull()
  })
})

describe('where a unit is, and a move between rooms', () => {
  const shelf = (calls: string[], accept: () => void = () => {}) => ({
    unit: async (_actor: string, id: string) => (id === 'shelf-1' ? { id, kind: 'pilot' } : null),
    profile: async () => null,
    joinedGame: async () => {},
    leftGame: async () => {},
    offer: async () => {
      calls.push('offer')
      return { unitId: 'shelf-1' }
    },
    accept: async () => {
      calls.push('accept')
      accept()
    },
    release: async () => {
      calls.push('release')
    },
    cancel: async () => {
      calls.push('cancel')
    },
    refuseLease: async () => {
      calls.push('refuseLease')
      return 'refused'
    },
  })

  test('a unit on the shelf, in a Game, or nowhere the player can see', async () => {
    const w = world({ account: () => shelf([]) as never })
    const { gameId, listed } = await starterGame(w)
    const pilot = listed.pilots[0]?._id as string
    const crawler = listed.crawlers[0]?._id as string
    expect(await w.call('entities.locate', { kind: 'pilot', id: 'shelf-1' })).toEqual({
      id: 'shelf-1',
      gameId: null,
      mayEdit: true,
    })
    expect(await w.call('entities.locate', { kind: 'pilot', id: pilot })).toEqual({
      id: pilot,
      gameId,
      mayEdit: false,
    })
    expect(await w.call('entities.locate', { kind: 'crawler', id: crawler })).toMatchObject({
      mayEdit: true,
    })
    expect(await w.call('entities.locate', { kind: 'crawler', id: crawler }, PLAYER)).toMatchObject(
      { mayEdit: false }
    )
    expect(await w.call('entities.locate', { kind: 'mech', id: 'shelf-1' })).toBeNull()
  })

  test('a move is one handoff; to where it already is, nothing', async () => {
    const calls: string[] = []
    const base = world()
    const w = world({
      account: () => shelf(calls) as never,
      game: (id) => ({ ...base.game(id), ...shelf(calls) }) as never,
    })
    const move = (gameId: string | null, appId = 'shelf-1') =>
      gameCall('entities.move', { kind: 'pilot', appId, gameId }, ORG, w.deps)
    expect(await move(null, 'gone')).toEqual({
      ok: false,
      refusal: 'That build could not be found',
    })
    expect(await move(null)).toEqual({ ok: true, value: null })
    expect(calls).toEqual([])
    expect(await move('g-1')).toEqual({ ok: true, value: null })
    expect(calls).toEqual(['offer', 'accept', 'release'])
  })

  test('a refusal across the handoff keeps its words; a defect stays one', async () => {
    let failure = new Error('A crewmate holds that')
    failure.name = 'RoomRefusal'
    const calls: string[] = []
    const base = world()
    const w = world({
      account: () => shelf(calls) as never,
      game: (id) =>
        ({
          ...base.game(id),
          ...shelf(calls, () => {
            throw failure
          }),
        }) as never,
    })
    const move = () =>
      gameCall('entities.move', { kind: 'pilot', appId: 'shelf-1', gameId: 'g-1' }, ORG, w.deps)
    expect(await move()).toEqual({ ok: false, refusal: 'A crewmate holds that' })
    expect(calls).toEqual(['offer', 'accept', 'refuseLease', 'cancel'])
    failure = new Error('disk full')
    await expect(move()).rejects.toThrow('disk full')
  })
})

describe("Discord's channels", () => {
  const bind = (w: ReturnType<typeof world>, channelId: string, gameId: string | null) =>
    w.db.sqlite
      .query(
        'insert into channel_bindings (channel_id, game_id, bound_by, channel_name, bound_at) values (?1, ?2, ?3, ?4, 5)'
      )
      .run(channelId, gameId, 'd-org', `#${channelId}`)
  const roll = { tableName: 'Core Mechanic', rolls: [17] }

  test('the player’s bindings, solo and per Game, and the current one', async () => {
    const w = world()
    const { gameId } = await starterGame(w)
    bind(w, 'c-solo', null)
    bind(w, 'c-game', gameId)
    expect(await w.call('channelBindings.mine', {})).toEqual({
      personal: { channelId: 'c-solo', channelName: '#c-solo', boundAt: 5 },
      games: [
        {
          gameId,
          gameName: expect.any(String),
          // Its creator organises and does not mediate, so cannot bind (ADR-068 §6).
          mayBind: false,
          binding: { channelId: 'c-game', channelName: '#c-game', boundAt: 5 },
        },
      ],
    })
    expect(await w.call('channelBindings.current', {})).toMatchObject({ channelId: 'c-solo' })
    expect(await w.call('channelBindings.current', { gameId })).toMatchObject({
      channelId: 'c-game',
    })
    expect(await w.call('channelBindings.current', {}, PLAYER)).toBeNull()
    expect(await w.call('channelBindings.current', { gameId: 'g-elsewhere' })).toBeNull()
  })

  test('a Game with no channel bound falls back to the roller’s own', async () => {
    const w = world()
    const { gameId } = await starterGame(w)
    expect(await w.call('channelBindings.current', { gameId })).toBeNull()
    bind(w, 'c-solo', null)
    expect(await w.call('channelBindings.current', { gameId })).toEqual({
      channelId: 'c-solo',
      channelName: '#c-solo',
      boundAt: 5,
      own: true,
    })
    bind(w, 'c-game', gameId)
    expect(await w.call('channelBindings.current', { gameId })).toEqual({
      channelId: 'c-game',
      channelName: '#c-game',
      boundAt: 5,
    })
  })

  test('a roll that cannot be posted', async () => {
    const w = world()
    const { gameId } = await starterGame(w)
    const post = (args: object, who = ORG) =>
      gameCall('channelBindings.postRoll', { roll, ...args }, who, w.deps)
    expect(await post({ gameId: 'g-elsewhere' })).toEqual({
      ok: false,
      refusal: 'Not a member of this Game',
    })
    expect(await post({ gameId })).toEqual({ ok: true, value: { kind: 'unbound' } })
    bind(w, 'c-game', gameId)
    expect(await post({ gameId, roll: { tableName: 'Core Mechanic', rolls: [0] } })).toEqual({
      ok: true,
      value: { kind: 'failed', channelId: 'c-game', message: 'That roll cannot be posted.' },
    })
    expect(await post({ gameId })).toEqual({
      ok: true,
      value: { kind: 'failed', channelId: 'c-game', message: 'Posting to Discord is not set up.' },
    })
  })

  test('the bot posts it as the pilot, or says why not', async () => {
    const sent: { url: string; body: Record<string, unknown> }[] = []
    let reply: () => Promise<Response> = async () => Response.json({ ok: true, messageId: 'm-1' })
    const w = world({
      bot: {
        fetch: (async (url: string, init: RequestInit) => {
          sent.push({ url, body: JSON.parse(init.body as string) })
          return reply()
        }) as never,
      },
    })
    const { gameId, listed } = await starterGame(w)
    const pilot = listed.pilots[0]
    bind(w, 'c-game', gameId)
    bind(w, 'c-solo', null)
    const post = (args: object) =>
      gameCall('channelBindings.postRoll', { roll, ...args }, ORG, w.deps)
    expect(await post({ gameId, pilotId: pilot?._id })).toEqual({
      ok: true,
      value: { kind: 'posted', channelId: 'c-game', messageId: 'm-1' },
    })
    expect(sent[0]?.url).toBe(relayUrl(BOT_RELAY_POST_ROLL_PATH))
    expect(sent[0]?.body).toMatchObject({
      channelId: 'c-game',
      tableName: 'Core Mechanic',
      rolls: [17],
      roller: pilot?.body.callsign ?? pilot?.body.name,
      ownerDiscordId: 'd-org',
    })
    await post({})
    expect(sent[1]?.body).toMatchObject({ channelId: 'c-solo', roller: 'Org' })
    reply = async () => Response.json({ ok: false, message: 'Missing access' }, { status: 403 })
    expect(await post({})).toEqual({
      ok: true,
      value: { kind: 'failed', channelId: 'c-solo', message: 'Missing access' },
    })
    reply = async () => new Response('nope', { status: 502 })
    expect(await post({})).toMatchObject({ value: { message: 'The bot did not answer.' } })
    reply = () => Promise.reject(new Error('down'))
    expect(await post({})).toMatchObject({ value: { message: 'The bot could not be reached.' } })
    reply = async () => Response.json({ ok: true, messageId: 'm-2' })
    w.db.sqlite.query('delete from channel_bindings where channel_id = ?1').run('c-game')
    expect(await post({ gameId })).toEqual({
      ok: true,
      value: { kind: 'posted', channelId: 'c-solo', messageId: 'm-2' },
    })
  })
})
