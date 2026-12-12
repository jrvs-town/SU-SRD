/**
 * The `/su` command list as the SRD's `/bot` page documents it, read from
 * the registered builder (`suCommand.data`) by the kit's `commandList`, so the
 * page cannot fall behind the bot: a subcommand added, renamed or re-described
 * here is on the page after `bun --filter discord-bot gen:command-list`, and
 * `commandList.test.ts` fails until it is.
 *
 * The rendered module is committed at `apps/web/src/generated/discordCommands.ts`;
 * the reference pages import it as data, never the bot itself.
 */

import type { CommandJson, CommandListEntry } from 'srdtown/bot'
import { commandList as kitCommandList, renderCommandListModule as kitRender } from 'srdtown/bot'
import { suCommand } from './commands/su'

export type { CommandListEntry }

/**
 * The subcommands that answer with no app account: the reference
 * tools and feedback. Everything else reads or writes a Game, so a new
 * subcommand (and every leaf of a group) needs an account until it is named here.
 */
const NO_ACCOUNT = new Set(['roll', 'lookup', 'feedback'])

/** Every leaf subcommand of `/su`, in registration order; a group's leaves under its name. */
export function commandList(
  command: CommandJson | { toJSON(): CommandJson } = suCommand.data
): CommandListEntry[] {
  return kitCommandList(command, { needsAccount: (path) => !NO_ACCOUNT.has(path) })
}

/** The committed module the reference pages import: the list as typed data. */
export function renderCommandListModule(entries: CommandListEntry[] = commandList()): string {
  return kitRender({
    entries,
    generator: 'apps/discord-bot/src/gen-command-list.ts',
    regenerate: 'bun --filter discord-bot gen:command-list',
  })
}
