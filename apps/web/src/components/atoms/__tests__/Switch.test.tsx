/**
 * Switch — the kit's st-switch held by SU's state: a press asks for the other
 * state and the switch stays put until `checked` changes.
 */
import { describe, expect, it } from 'bun:test'
import type { StSwitch } from 'srdtown/ui/switch'
import 'srdtown/ui/switch'
import { render } from '@testing-library/react'
import { Switch } from '../Switch'

async function inner(host: StSwitch): Promise<HTMLButtonElement> {
  await host.updateComplete
  const button = host.shadowRoot?.querySelector('button')
  if (!button) throw new Error('st-switch rendered no button')
  return button
}

describe('Switch', () => {
  it('asks for the other state and waits for checked to change', async () => {
    const asked: boolean[] = []
    const { container, rerender } = render(
      <Switch checked={false} onChange={(next) => asked.push(next)}>
        Share on the Reference
      </Switch>
    )
    const host = container.querySelector('st-switch') as StSwitch
    expect(host.classList.contains('su-switch')).toBe(true)
    ;(await inner(host)).click()
    await host.updateComplete
    expect(asked).toEqual([true])
    expect(host.checked).toBe(false)

    rerender(
      <Switch checked onChange={(next) => asked.push(next)}>
        Share on the Reference
      </Switch>
    )
    await host.updateComplete
    expect(host.checked).toBe(true)
    expect((await inner(host)).getAttribute('aria-checked')).toBe('true')
  })

  it('ignores a press while disabled', async () => {
    const asked: boolean[] = []
    const { container } = render(
      <Switch checked={false} disabled onChange={(next) => asked.push(next)}>
        Share
      </Switch>
    )
    const host = container.querySelector('st-switch') as StSwitch
    ;(await inner(host)).click()
    expect(asked).toEqual([])
  })
})
