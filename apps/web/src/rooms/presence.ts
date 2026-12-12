/**
 * Who is at a Game's table: the members whose socket on the Game room says
 * they sit at it (`HERE_ACT`), held on the socket (its hibernation
 * attachment), never stored. Every member's socket hears presence; one that
 * never sat (the Play landing's Game card) does not count as here. The
 * Worker reads each socket's presence with the kit's `isHere` and
 * `presentMembers` (`srdtown/worker/rooms`); this file keeps what the
 * browser shares.
 */

import type { ServerMessage } from './protocol'

/** The room socket's Sec-WebSocket-Protocol; the session cookie signs it in. */
export const ROOM_PROTOCOL = 'su-room'

/** The act a socket sends to sit at the table (`{ here: true }`) or leave it; sent again on reconnect. */
export const HERE_ACT = 'presence.here'

/** What the room sends every socket whenever who is here changes. */
export type PresenceMessage = Extract<ServerMessage, { type: 'presence' }>
