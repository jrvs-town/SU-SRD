import { createElement } from 'react'
import type { DiscordReplyBlock, DiscordReplySample } from 'srdtown/ui/discord-reply'
import type { SampleBlock, SampleButton, SampleReply } from '../generated/discordSamples'
import { MARK_SRC } from '../lib/documentHead'
import { referenceCopy } from '../messages/reference'

/**
 * DiscordReply — a screenshot of the bot's reply, drawn: the command as
 * typed, then the reply the bot's own builders return (`DISCORD_SAMPLES`,
 * generated from `apps/discord-bot/src/sampleReplies.ts`), so the picture
 * cannot drift from what the bot sends. It is `srdtown/ui`'s
 * `st-discord-reply`, in Discord's colours, fitted to this page in
 * `discord-reply.css`. A reference page loads no script for it: its tag is
 * server-rendered with its shadow root (`astro/lib/stamps.ts`), so the reply
 * goes to it as a JSON attribute. Decorative: the controls are pictures of
 * controls, so the whole figure reads as one image.
 */

const button = (b: SampleButton) => ({
  label: b.label,
  primary: b.kind === 'action' && b.style === 1,
  link: b.kind === 'link',
})

function block(b: SampleBlock): DiscordReplyBlock {
  switch (b.kind) {
    case 'section':
      return {
        kind: 'section',
        content: b.text,
        ...(b.thumbnail ? { thumbnail: b.thumbnail.url } : {}),
        ...(b.button ? { button: button(b.button) } : {}),
      }
    case 'buttons':
      return { kind: 'buttons', buttons: b.buttons.map(button) }
    default:
      return b
  }
}

/** A sample as the kit's picture takes it. */
function kitReply(sample: SampleReply): DiscordReplySample {
  return {
    command: sample.command,
    accent: sample.data.accent,
    blocks: sample.data.blocks.map(block),
  }
}

export function DiscordReply({ sample, label }: { sample: SampleReply; label: string }) {
  return createElement('st-discord-reply', {
    className: 'su-discord',
    reply: JSON.stringify(kitReply(sample)),
    label,
    author: referenceCopy('siteName'),
    avatar: MARK_SRC,
    tag: referenceCopy('app'),
  })
}
