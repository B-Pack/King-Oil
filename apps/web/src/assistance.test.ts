import { expect, it } from 'vitest'
import { presetConfig } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { costPrompt, guideData, hintFor, levelDefaults, helpScope } from './assistance'

const config = presetConfig('sandbox')
function room(): Snapshot {
  return {
    code: 'ABCDEF',
    config,
    publicCash: false,
    turn: 2,
    phase: 'draw',
    active: 'a',
    revision: 1,
    closed: [],
    ledger: [],
    strikes: [],
    events: [],
    card: null,
    remaining: 0,
    bank: 186000,
    paused: false,
    debt: null,
    hold: null,
    offer: null,
    pipes: [],
    auction: null,
    report: null,
    plotCount: 9,
    seats: ['a', 'b'].map((id, i) => ({
      id,
      name: 'Seat ' + id,
      ready: true,
      connected: true,
      colour: i ? 'red' : 'sky',
      plots: [i + 1],
      cash: i ? null : 80000,
      eliminated: false,
      unpaid: 0,
    })),
  }
}
it('uses active setup values and excludes disabled mechanisms from active help', () => {
  const r = room()
  r.config = {
    ...config,
    startingCash: 52000,
    auctionSeconds: 42,
    target: 1,
    victory: 'production',
    properties: 41,
  }
  const before = structuredClone(r)
  const reference = JSON.stringify(guideData(r).reference)
  for (const text of ['$52,000', '42s per bidder', '41 plots', '1 producing well.'])
    expect(reference).toContain(text)
  expect(reference).not.toMatch(/survey|moratorium|crash|discovery/i)
  expect(r).toEqual(before)
  r.config.surveys = true
  expect(guideData(r).rules.join(' ')).toContain('$2,500')
})
it('only guides the correct seat from public information and never acts or previews a secret', () => {
  const r = room()
  expect(hintFor(r, 'b', null)).toBeUndefined()
  const normal = hintFor(r, 'a', null)
  expect(normal?.control).toBe('draw')
  r.seats[1].cash = 12345
  r.seats[1].name = 'Private person'
  expect(hintFor(r, 'a', null)).toEqual(normal)
  r.phase = 'purchase'
  expect(hintFor(r, 'a', { plot: 9 })?.text).toBe('10 sites cost $10,000.')
  r.card = { kind: 'event', event: 'discovery', value: 0, max: 0, purchase: false, rate: 0 }
  r.hold = { kind: 'card', at: 0, message: 'hidden' }
  expect(hintFor(r, 'a', null)).toBeUndefined()
  r.passPlay = { seat: 'a', locked: true }
  expect(helpScope(r, 'a')).not.toBe(helpScope(r, 'b'))
  expect(hintFor(r, 'a', null)).toBeUndefined()
})
it('keeps confirmation prompts separate from the rules and does not hide mandatory decisions', () => {
  const r = room()
  expect(levelDefaults('experienced').hints).toBe(false)
  expect(levelDefaults('beginner').confirm).toBe(true)
  expect(costPrompt(r, { type: 'maxBid', amount: 5000 }, 'a')).toContain('$5,000')
  expect(costPrompt(r, { type: 'payFine' }, 'a')).toBeUndefined()
  expect(costPrompt(r, { type: 'continue' }, 'a')).toBeUndefined()
  r.phase = 'debt'
  expect(hintFor(r, 'a', null)?.required).toBe(true)
})
