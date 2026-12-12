import type { RoomMigrations as Migrations } from 'srdtown/worker/rooms'
import {
  ACCOUNT_ROOM_DISCORD_NAME,
  ACCOUNT_ROOM_GAMES,
  ACCOUNT_ROOM_RECORD_STAMPS,
  ACCOUNT_ROOM_SOLO_AREA,
  ACCOUNT_ROOM_STAMPS,
  ACCOUNT_ROOM_TABLES,
} from './account/schema'
import {
  GAME_ROOM_CHANGE_LOG,
  GAME_ROOM_NANITES,
  GAME_ROOM_PREP,
  GAME_ROOM_SALVAGE_OFFERS,
  GAME_ROOM_SESSION,
  GAME_ROOM_STAMPS,
  GAME_ROOM_TABLE_STATE,
  GAME_ROOM_TABLES,
} from './game/schema'

/** A player's shelf (ADR-064 §1). Append a step; never edit a shipped one. */
export const ACCOUNT_ROOM: Migrations = [
  ACCOUNT_ROOM_TABLES,
  ACCOUNT_ROOM_STAMPS,
  ACCOUNT_ROOM_RECORD_STAMPS,
  ACCOUNT_ROOM_SOLO_AREA,
  ACCOUNT_ROOM_GAMES,
  ACCOUNT_ROOM_DISCORD_NAME,
]

/** A Game and its live table (ADR-064 §2). Append a step; never edit a shipped one. */
export const GAME_ROOM: Migrations = [
  GAME_ROOM_TABLES,
  GAME_ROOM_STAMPS,
  GAME_ROOM_TABLE_STATE,
  GAME_ROOM_CHANGE_LOG,
  GAME_ROOM_NANITES,
  GAME_ROOM_SESSION,
  GAME_ROOM_PREP,
  GAME_ROOM_SALVAGE_OFFERS,
]
