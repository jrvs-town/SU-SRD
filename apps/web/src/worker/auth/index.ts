/**
 * Sign-in, on the site Worker: the kit's `createAuth` (`srdtown/worker/auth`),
 * set up for salvageunion.io. Accounts and sessions live in the shared D1
 * database (`apps/web/migrations/0007_sign_in.sql`), the session in an
 * HttpOnly `su_session` cookie.
 *
 *   - `GET /auth/sign-in?to=` → Discord, with PKCE; `to` is a path on this
 *     site, so an invite comes straight back to itself.
 *   - `GET /auth/callback` → the account saved, a session opened, back to `to`;
 *     a round trip that did not finish goes back there signed out, marked
 *     (`SIGN_IN_FAILED`) so the page can say so.
 *   - `GET /auth/session` → who is signed in (`SessionAnswer`), or 401.
 *   - `POST /auth/sign-out` → the session closed.
 *   - `GET /auth/activity` → the Discord application's client id, for the
 *     Activity's Embedded App SDK; `POST /auth/activity {code}` → that SDK's
 *     code traded for a session and Discord's access token (`ActivityToken`).
 *   - `POST /auth/test-sign-in` → the test seam, only where `TEST_AUTH` is
 *     exactly `'true'` (never production's `wrangler.jsonc`); no route elsewhere.
 *
 * An admin is a Discord id `ADMIN_DISCORD_IDS` lists.
 *
 * A Worker Preview has its own origin, which Discord would have to list. With
 * `AUTH_CALLBACK_ORIGIN` set, its round trip comes back through that origin's
 * `/auth/callback` instead, which hands the code on to the Preview named in
 * the state (a `PREVIEW_SUFFIX` host only). The Preview trades it there: PKCE
 * ties the code to the verifier in its own cookie, so the hand-off carries
 * nothing another host could use.
 */

import { APP_BASE } from 'game-domain/appAddress'
import type { Auth, Identity as KitIdentity } from 'srdtown/worker/auth'
import { createAuth } from 'srdtown/worker/auth'
import type { Sql } from 'srdtown/worker/d1'
import { d1Sql } from 'srdtown/worker/d1'
import { AUTH_PATHS } from '../../lib/auth/paths'
import { SIGN_IN_FAILED } from '../../lib/auth/signInMark'
import type { SharedDb } from '../shared/db'

export { discordAvatar } from 'srdtown/worker/auth'

/** A Worker Preview of su-srd (`<alias>-su-srd.alxjrvs.workers.dev`): the only hosts a callback hands a code on to. */
const PREVIEW_SUFFIX = '-su-srd.alxjrvs.workers.dev'

export type AuthDeps = {
  sql: Sql
  /** Unset, nobody can sign in with Discord. */
  discord?: { clientId: string; clientSecret: string } | undefined
  /** `AUTH_CALLBACK_ORIGIN`: whose `/auth/callback` Discord returns to. Unset, this origin's. */
  callbackOrigin?: string | undefined
  /**
   * Deletes everything the account holds in the rooms and the shared database:
   * `null` once it is gone, or the refusal to answer (`deleteRoomAccount`).
   */
  removeAccount(who: Identity): Promise<Response | null>
  /** `ADMIN_DISCORD_IDS`, as `identityOf` reads it. */
  adminIds?: string | undefined
  /** `TEST_AUTH === 'true'`. */
  testAuth: boolean
  now?: () => number
}

/**
 * Who a Worker route's caller is. `discordId` is never null: the rooms key
 * people by it, so a test account (no Discord) answers a stable stand-in,
 * `test:` and the SHA-256 of its email, which no Discord id can equal.
 */
export type Identity = { accountId: string; discordId: string; admin: boolean }

const narrow = ({ accountId, discordId, admin }: KitIdentity): Identity => ({
  accountId,
  discordId,
  admin,
})

function authFor(deps: AuthDeps): Auth {
  return createAuth({
    sql: deps.sql,
    discord: deps.discord,
    cookiePrefix: 'su',
    paths: AUTH_PATHS,
    frontDoor: `${APP_BASE}/`,
    failedMark: SIGN_IN_FAILED,
    adminIds: deps.adminIds,
    removeAccount: (who) => deps.removeAccount(narrow(who)),
    activity: true,
    callbackOrigin: deps.callbackOrigin,
    previewSuffix: PREVIEW_SUFFIX,
    testSignIn: deps.testAuth,
    ...(deps.now ? { now: deps.now } : {}),
  })
}

/** The answer for an `/auth/*` request, or `null` for a path that is not one. */
export function handleAuth(request: Request, deps: AuthDeps): Promise<Response | null> {
  return authFor(deps).handle(request)
}

/**
 * @public For the rooms and the shared reads' signed-in routes.
 *
 * Who the request's session cookie signs in, or `null`. `admin` is a Discord
 * id `ADMIN_DISCORD_IDS` lists (comma-separated). Mints nothing, and never
 * renews the session: only `/auth/session` sets the cookie again.
 */
export async function identityOf(
  request: Request,
  env: { SHARED: SharedDb; ADMIN_DISCORD_IDS?: string },
  now = Date.now()
): Promise<Identity | null> {
  const who = await authFor({
    sql: d1Sql(env.SHARED),
    adminIds: env.ADMIN_DISCORD_IDS,
    removeAccount: async () => null,
    testAuth: false,
    now: () => now,
  }).identityOf(request)
  return who === null ? null : narrow(who)
}
