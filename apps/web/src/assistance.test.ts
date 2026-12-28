import { options, available } from './phone/planning'
import { expect, it } from 'vitest'
import { eventRegistry, presetConfig } from '@king/config'
import type { Snapshot } from '@king/protocol'
import { activeTips, lessons, costPrompt, guideData, hintFor, levelDefaults, helpScope } from './assistance'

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

it('links each enabled event to a searchable chapter and its strategy tip', () => {
  const r = room()
  r.config = {
    ...presetConfig('tycoon'),
    agreements: true,
    refineries: true,
    portfolios: true,
    planning: true,
    planSeconds: 20,
    autoBid: true,
    turnSeconds: 30,
  }
  const topics = lessons(r)
  for (const event of eventRegistry) {
    const index = topics.findIndex((t) => t.id === event.id)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(activeTips(r).find((t) => t.page === 12 + index)?.text).toContain(topics[index].tip)
    r.card = guideData(r).plan.cards.find((c) => c.event === event.id)!
    r.hold = { kind: 'card', at: 0, message: 'draw' }
    expect(hintFor(r, 'a', null)?.page).toBe(12 + index)
    r.config.events[event.id]!.enabled = false
    expect(lessons(r).some((t) => t.id === event.id)).toBe(false)
    r.config.events[event.id]!.enabled = true
  }
})

it('plans one private plot choice alongside individual sites and checks ownership again after a trade', () => {
  const r = room()
  r.config = { ...config, planning: true }
  const me = r.seats[0]
  me.plots.push(5)
  r.phase = 'drill'
  r.remaining = 2
  const before = structuredClone(r)
  const plans = options(r, me)
  expect(plans.filter((a) => a.type === 'drillPlot')).toEqual([
    { type: 'drillPlot', plot: 1 },
    { type: 'drillPlot', plot: 5 },
  ])
  expect(plans.some((a) => a.type === 'drill')).toBe(true)
  const plan = { type: 'drillPlot', plot: 5 } as const
  expect(available(r, me, plan)).toBe(true)
  expect(available({ ...r, remaining: 0 }, me, plan)).toBe(false)
  expect(available({ ...r, active: 'b' }, me, plan)).toBe(false)
  expect(r).toEqual(before)
  me.plots.pop()
  expect(available(r, me, plan)).toBe(false)
})

it('offers the configured survey only for an eligible regular purchase and links to the active rule', () => {
  const r = room()
  r.config = { ...config, surveys: true, surveyPrice: 3400 }
  const plot = { plot: 9 }
  r.phase = 'land'
  expect(hintFor(r, 'a', plot)?.control).toBe('buy')
  expect(hintFor(r, 'a', null)?.text).toMatch(/regular turns/)
  r.phase = 'purchase'
  const hint = hintFor(r, 'a', plot)!
  expect(hint.control).toBe('survey-before-buy')
  expect(hint.text).toContain('$3,400')
  expect(lessons(r)[hint.page - 12].id).toBe('survey')
  expect(hintFor(r, 'b', plot)).toBeUndefined()
  r.surveys = [{ plot: 9, message: 'private signal' }]
  expect(hintFor(r, 'a', plot)?.control).toBe('buy')
  expect(JSON.stringify(hintFor(r, 'a', plot))).not.toContain('private signal')
  r.surveys = []
  r.seats[0].cash = 3399
  expect(hintFor(r, 'a', plot)?.control).toBe('buy')
  r.seats[0].cash = 50000
  r.modifiers = [{ id: 'moratorium', region: 0, through: 6, value: 0 }]
  expect(hintFor(r, 'a', plot)?.control).toBe('buy')
  r.modifiers = []
  r.config.surveys = false
  expect(hintFor(r, 'a', plot)?.control).toBe('buy')
})

it('explains only enabled computer offer timings and keeps closed prices out of the guide', () => {
  const r = room()
  expect(JSON.stringify(lessons(r))).not.toContain('Computer offers')
  r.config = { ...config, computerOffers: true, offerSeconds: 75, offerInterval: 2 }
  r.offerInbox = {
    muted: false,
    receipts: [
      {
        turn: 1,
        round: 1,
        computer: 'b',
        kind: 'sell',
        plot: 1,
        prices: [{ step: 'opening', amount: 36500 }],
        result: 'expired',
      },
    ],
  }
  expect(JSON.stringify(lessons(r))).toContain('every 2 rounds')
  expect(guideData(r).rules.join(' ')).toContain('75-second')
  expect(JSON.stringify(guideData(r))).not.toMatch(/36,?500/)
})
