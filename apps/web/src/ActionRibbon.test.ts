import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Activity, Snapshot } from '@king/protocol'
import { ActionRibbon } from './ActionRibbon'

vi.mock('./session', () => ({ now: () => 10000 }))

function render(event: Partial<Activity>, overrides: Partial<Snapshot> = {}) {
  const room = {
    seats: [{ id: 'a', name: 'Ada', company: 'Prairie Oil', colour: 'red' }],
    activity: [
      {
        at: 9500,
        turn: 2,
        revision: 3,
        kind: 'payment',
        seatId: 'a',
        text: 'Settled.',
        payments: [],
        ...event,
      },
    ],
    ...overrides,
  } as Snapshot
  return renderToStaticMarkup(createElement(ActionRibbon, { room, reduced: true }))
}
it('totals visible recipients and omits amounts when payments are redacted', () => {
  const bill = { from: 'a', to: 'b', amount: 3000, category: 'payment' as const }
  const banner = render({ payments: [bill, bill, { ...bill, to: 'c' }] })
  expect(banner).toContain('Prairie Oil')
  expect(banner).toContain('2 recipients')
  expect(banner).toContain('$9,000')
  expect(render({})).not.toContain('$')
})
it('announces the bankruptcy inventory and suppresses old or skipped banners', () => {
  const failed = { kind: 'bankruptcy' }
  const auction = { bankrupt: 'a', lots: [1, 2, 3] } as Snapshot['auction']
  expect(render(failed, { auction })).toContain('Prairie Oil · Bankrupt · 3 plots at auction')
  expect(render({ ...failed, at: 1000 }, { auction })).toBe('')
  expect(render(failed, { skipping: true })).toBe('')
})
