/**
 * The foot's "Install app" (`../installPrompt.ts`, and the kit's
 * `st-install-prompt` in `Footer.tsx`): drawn only while the browser has an
 * install to offer, spent in one press, and never opened by the page itself.
 */

import { afterEach, describe, expect, test } from 'bun:test'
import { act, render, screen } from '@testing-library/react'
import { holdInstallOffer } from 'srdtown/ui/install-prompt'
import { Footer } from '../../components/compositions/Footer'
import { watchInstall } from '../installPrompt'

/** The browser's offer: an event whose `prompt()` opens its dialog. */
function offer() {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<unknown>
    userChoice: Promise<{ outcome: 'dismissed' }>
    prompts: number
  }
  event.prompts = 0
  event.prompt = () => {
    event.prompts++
    return Promise.resolve()
  }
  event.userChoice = Promise.resolve({ outcome: 'dismissed' })
  return event
}

function fakeHost() {
  const listeners: ((event: Event) => void)[] = []
  return {
    host: {
      addEventListener: (_type: string, listener: (event: Event) => void) =>
        void listeners.push(listener),
    },
    emit: (event: Event) => {
      for (const listener of listeners) listener(event)
    },
  }
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

describe('watching for the offer', () => {
  test('nothing loads, and nothing is asked, until the browser offers', () => {
    const fake = fakeHost()
    let loads = 0
    watchInstall(fake.host, () => {
      loads++
      return Promise.resolve({ holdInstallOffer: () => undefined })
    })
    expect(loads).toBe(0)
  })

  test("the offer is held, not shown, and handed to the kit: the browser's own banner stays shut", async () => {
    const fake = fakeHost()
    const handed: Event[] = []
    watchInstall(fake.host, () => Promise.resolve({ holdInstallOffer: (e) => void handed.push(e) }))
    const event = offer()
    fake.emit(event)
    expect(event.defaultPrevented).toBe(true)
    await settle()
    expect(handed).toEqual([event])
    expect(event.prompts).toBe(0)
  })

  test('a chunk that will not load leaves the page as it was', async () => {
    const fake = fakeHost()
    watchInstall(fake.host, () => Promise.reject(new Error('offline')))
    const event = offer()
    fake.emit(event)
    await settle()
    // Held all the same (no banner), and never asked.
    expect(event.defaultPrevented).toBe(true)
    expect(event.prompts).toBe(0)
  })
})

describe("the foot's control", () => {
  afterEach(() => {
    // Whatever a test left held, an install takes away.
    dispatchEvent(new Event('appinstalled'))
  })

  const control = () => screen.getByRole('button', { name: 'Install app', hidden: true })
  const prompt = () => control().closest('st-install-prompt') as HTMLElement

  test('waits, hidden, until there is an offer, then a press spends it once', async () => {
    render(<Footer links={[]} poweredBySalvageUrl="/mark.webp" />)
    await settle()
    expect(prompt().hasAttribute('available')).toBe(false)
    const event = offer()
    await act(async () => holdInstallOffer(event))
    expect(prompt().hasAttribute('available')).toBe(true)
    // Shown now, so a reader can reach it.
    expect(screen.getByRole('button', { name: 'Install app' })).toBe(control())
    await act(async () => control().click())
    await act(async () => control().click())
    expect(event.prompts).toBe(1)
    expect(prompt().hasAttribute('available')).toBe(false)
  })

  test('a press anywhere else spends nothing, and a later offer draws it again', async () => {
    render(
      <Footer links={[{ href: '/privacy/', label: 'Privacy' }]} poweredBySalvageUrl="/mark.webp" />
    )
    const first = offer()
    await act(async () => holdInstallOffer(first))
    await act(async () => screen.getByRole('link', { name: 'Privacy' }).click())
    expect(first.prompts).toBe(0)
    await act(async () => control().click())
    expect(prompt().hasAttribute('available')).toBe(false)
    const later = offer()
    await act(async () => holdInstallOffer(later))
    expect(prompt().hasAttribute('available')).toBe(true)
  })

  test("the page script's own loader hands the offer to the kit", async () => {
    render(<Footer links={[]} poweredBySalvageUrl="/mark.webp" />)
    const fake = fakeHost()
    watchInstall(fake.host)
    fake.emit(offer())
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(prompt().hasAttribute('available')).toBe(true)
  })

  test('installing takes the control away', async () => {
    render(<Footer links={[]} poweredBySalvageUrl="/mark.webp" />)
    await act(async () => holdInstallOffer(offer()))
    expect(prompt().hasAttribute('available')).toBe(true)
    await act(async () => void dispatchEvent(new Event('appinstalled')))
    expect(prompt().hasAttribute('available')).toBe(false)
  })
})
