import {
  bidStep,
  refineryPrice,
  contractDiscount,
  refiningBonus,
  boardFor,
  canPipe,
  drillPrice,
  eventRegistry,
  gamePlan,
  noSiteFee,
  openSites,
  owner,
  pipePrice,
  pipeRates,
  presetConfig,
  victoryLabel,
} from '@king/config'
import type { Action, Assistance, GameConfig, Preview, Snapshot } from '@king/protocol'

export const money = (n: number) => '$' + n.toLocaleString('en-US')
export const standard = presetConfig('classic')
export function levelDefaults(level: Assistance) {
  const detailed = level === 'beginner',
    minimal = level === 'experienced'
  return {
    level,
    intro: !minimal,
    hints: !minimal,
    tips: detailed,
    walkthroughs: !minimal,
    highlight: detailed,
    confirm: detailed,
  }
}
export type HelpPrefs = ReturnType<typeof levelDefaults>
export const settings = {
  intro: 'Automatic quick start',
  hints: 'Contextual hints',
  tips: 'Strategic tips',
  walkthroughs: 'First-time explanations',
  highlight: 'Highlight relevant controls',
  confirm: 'Confirm optional spending',
}
export function helpScope(room: Snapshot, seat: string | null) {
  return 'king-oil:help:v1' + (room.passPlay && seat ? ':' + seat : '')
}
export function preferences(c: GameConfig, key: string): HelpPrefs {
  const prefs = levelDefaults(c.assistance)
  prefs.intro &&= c.intro
  prefs.hints &&= c.hints
  prefs.walkthroughs &&= c.walkthroughs
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      saved &&
      ['beginner', 'standard', 'experienced', 'custom'].includes(saved.level) &&
      Object.keys(settings).every((k) => typeof saved[k] === 'boolean')
    )
      return saved
  } catch {
    /* Storage can be disabled in private browsing. */
  }
  return prefs
}
export function costPrompt(room: Snapshot, action: Action, seat: string) {
  const cost = (label: string, n: number) => label + ' for ' + money(n) + '?'
  switch (action.type) {
    case 'buy':
      return cost('Buy plot ' + action.plot, boardFor(room).plots[action.plot - 1]?.price ?? 0)
    case 'pipe':
      return cost('Build a pipeline from ' + action.from + ' to ' + action.to, pipePrice)
    case 'maxBid':
      return 'Authorize bids up to ' + money(action.amount) + ' for this lot?'
    case 'bid':
      return 'Bid ' + money(action.amount) + ' on this property?'
    case 'refine':
      return cost('Build a refinery on plot ' + action.plot, refineryPrice)
    case 'acceptRate':
      return room.offer ? cost('Accept the pipeline agreement', room.offer.price) : undefined
    case 'survey':
      return cost('Survey plot ' + action.plot, room.config?.surveyPrice ?? 0)
    case 'acceptPortfolio':
    case 'accept':
      if (room.offer)
        return cost(
          (room.offer.buyer === seat ? 'Buy' : 'Sell') +
            (room.offer.plots ? ' all ' + room.offer.plots.length + ' plots' : ' plot ' + room.offer.plot),
          room.offer.price,
        )
  }
}
export const tipLibrary = [
  {
    page: 1,
    text: 'More sites give you more chances to drill, but buying land uses cash you may need later.',
  },
  { page: 1, text: 'A larger property can still contain dry holes. The price reflects the number of sites.' },
  { page: 3, text: 'Set aside enough cash to cover the full number of drills you declare.' },
  { page: 5, text: 'Neighbouring owners and producing wells matter when comparing pipeline income.' },
  { page: 6, text: 'A low opening bid can still lead to expensive recurring pipeline bills.' },
  { page: 6, text: 'A bankrupt company’s land may come with productive wells and existing pipes.' },
  {
    page: 2,
    text: 'Review your bills and cash reserve before expanding. Future income cannot cancel today’s bill.',
  },
  { page: 7, text: 'An asset can count towards your final score without helping you pay today’s bills.' },
]
export function guideData(room: Snapshot | null) {
  const c = room?.config ?? standard
  const n = room ? Math.max(2, room.seats.length) : 4
  const plan = gamePlan(c, n)
  const cards = plan.cards
  const land = cards.filter((c) => c.purchase).length
  const royalties = [...new Set(cards.filter((s) => s.kind === 'royalty').map((s) => s.rate))].sort(
    (a, b) => a - b,
  )
  const production = royalties.length
    ? 'Production cards pay ' + royalties.map(money).join(' / ') + ' per producing well.'
    : 'No production cards in this deck.'
  const events = eventRegistry
    .filter((e) => cards.some((v) => v.event === e.id))
    .map((e) => {
      const v = c.events[e.id]!
      return (
        e.name +
        ' ×' +
        v.quantity +
        (e.unit
          ? ' · ' + (e.unit.startsWith('$') ? money(v.value) + e.unit.slice(1) : v.value + e.unit)
          : '') +
        '. ' +
        e.description
      )
    })
  const { sites, plots } = boardFor(plan)
  const rules = [
    c.surveys
      ? 'Survey an owned plot once with at least four open sites for ' +
        money(c.surveyPrice) +
        '. The private signal is uncertain and never identifies a socket.'
      : '',
    c.market && cards.some((v) => v.event === 'boom' || v.event === 'crash' || v.event === 'shortage')
      ? 'Market events change production royalties. Regional changes apply to wells in that region only.'
      : '',
    c.agreements
      ? 'In Pipelines either owner can negotiate a one-time payment from the receiving plot to the source for a ' +
        money(contractDiscount) +
        ' discount per well on future bills. Ownership or line count changes cancel the discount without refund.'
      : '',
    c.refineries
      ? 'Build a refinery for ' +
        money(refineryPrice) +
        ' in Pipelines. The hub and directly linked plots in its region earn ' +
        money(refiningBonus) +
        ' extra per producing well on royalty cards, once even if several refineries serve them. A disconnected refinery goes dormant. Refineries follow the land.'
      : '',
    c.portfolios
      ? 'In Private trade choose All properties to buy or sell the entire portfolio for one price. Wells and outgoing lines follow the land. Lines between plots with the same owner go idle. The seller stays in play and may face the no-site fine. Counteroffers change only the total price.'
      : '',
    c.planning
      ? 'Prepare private actions on your device while waiting. Confirm each action on your turn. The server checks the current card, ownership and funds.'
      : '',
    c.autoBid
      ? 'Set a private maximum when bidding. Each raise authorizes the next step up to that ceiling for this lot.'
      : '',
  ].filter(Boolean)
  const win = victoryLabel(c) + '.'
  const time = c.turnSeconds
    ? c.turnSeconds +
      ' seconds per turn. Expiry forfeits the turn. Committed costs and mandatory losses still apply.'
    : room?.inactivity
      ? 'Five minutes of inactivity forfeits the turn with a $10,000 penalty.'
      : 'Unlimited turns.'
  const pacing = time + ' ' + c.auctionSeconds + ' seconds per bidder.'
  const config = [
    {
      classic: 'Classic King Oil',
      expanded: 'Expanded King Oil',
      tycoon: 'Oil Tycoon · Experimental',
      sandbox: 'Custom Sandbox',
    }[c.preset] +
      ' · ' +
      (room && room.seats.length < 2 ? 'Preview for two' : n + ' players') +
      ' · ' +
      c.maxPlayers +
      ' seats.',
    plots.length +
      ' plots · ' +
      sites.length +
      ' sites · ' +
      (c.properties ? 'manual size' : c.density + ' density') +
      ' · ' +
      (room?.drilling ?? 'hard') +
      ' drilling.',
    money(plan.supply) +
      ' total · ' +
      money(c.startingCash) +
      ' each · ' +
      money(plan.reserve) +
      ' opening reserve. ' +
      c.economy +
      ' economy.',
    cards.length +
      ' cards · ' +
      land +
      ' land sales (' +
      Number(((100 * land) / cards.length).toFixed(3)) +
      '%). ' +
      (c.reshuffle === 'each' ? 'Draw with replacement.' : 'Reshuffle when empty.'),
    pacing,
    win,
    ...rules,
    ...events,
  ]
  const quick = [
    [
      'Start a company',
      'Buy a vacant plot in the opening round. Each drilling site adds $1,000 to its price.',
    ],
    [
      'Draw a Wildcat',
      'Pay pipeline bills first. Follow the card from top to bottom. ' +
        (land
          ? 'You may buy one more plot after drilling only if the card permits it.'
          : 'No additional land sales appear in this deck.'),
    ],
    [
      'Commit, then drill',
      'Choose how many wells to drill within the card limit. Shallow costs ' +
        money(drillPrice.shallow) +
        ', medium ' +
        money(drillPrice.medium) +
        ', deep or dry ' +
        money(drillPrice.deep) +
        '. Only dry holes give no oil.',
    ],
    [
      'Collect and connect',
      production +
        ' All strikes count equally. Four producing wells on one plot can support a pipeline to a neighbour, who pays you royalties.',
    ],
    [
      'Keep cash on hand',
      'Sell property to cover bills. Bankruptcy eliminates your company and can send your plots to auction.',
    ],
    ['How you win', win],
  ]
  const reference: [number, string, string][] = [
    [
      2,
      'Your turn',
      'Pay bills → draw → collect → declare → drill' +
        (land ? ' → optional land.' : '.') +
        (cards.some((c) => c.kind === 'fire') ? ' Fire replaces the normal sequence.' : '') +
        (events.length ? ' Events replace the normal sequence.' : ''),
    ],
    [
      1,
      'Land',
      'One opening purchase. ' +
        (land ? 'Later, one optional purchase on a sale card. ' : 'No land sale cards. ') +
        '$1,000 per site.',
    ],
    [
      3,
      'Drilling',
      'Shallow ' +
        money(drillPrice.shallow) +
        ' · medium ' +
        money(drillPrice.medium) +
        ' · deep or dry ' +
        money(drillPrice.dry) +
        '. No open sites costs ' +
        money(noSiteFee) +
        '.',
    ],
    [
      4,
      'Wildcat',
      production + (cards.some((c) => c.kind === 'depletion') ? ' Depletion pays $500 total.' : ''),
    ],
    [
      5,
      'Pipelines',
      money(pipePrice) +
        ' each. Four, five or six producing wells support one, two or three lines. Destination owners pay ' +
        pipeRates.slice(1).map(money).join(' / ') +
        ' per producing well.',
    ],
    [
      6,
      'Bankruptcy',
      'Sell land to pay debts or face elimination. Auctions start at ' +
        money(bidStep) +
        ' with ' +
        money(bidStep) +
        ' steps and ' +
        c.auctionSeconds +
        's per bidder. Passing exits that lot.',
    ],
    [7, 'Winning', win],
    [9, 'This table', config.join(' ')],
  ]
  return { quick, reference, config, rules, events, production, plan, c, pacing }
}

export interface Hint {
  id: string
  page: number
  title: string
  text: string
  detail: string
  control?: string
  required: boolean
}
export function hintFor(room: Snapshot, id: string, target: Preview): Hint | undefined {
  const me = room.seats.find((s) => s.id === id)
  if (
    !me ||
    me.eliminated ||
    room.paused ||
    room.passPlay?.locked ||
    room.phase === 'finished' ||
    room.phase === 'lobby'
  )
    return
  const make = (
    id: string,
    page: number,
    title: string,
    text: string,
    detail: string,
    control?: string,
    required = false,
  ): Hint => ({ id, page, title, text, detail, control, required })
  if (room.auction && !room.hold) {
    if (room.auction.bidder !== id) return
    return make(
      'auction',
      6,
      'Auction',
      'Bid or pass before time runs out.',
      'Review cash, producing wells and pipeline obligations. Passing lasts for this lot.',
      'bid',
      true,
    )
  }
  if (room.active !== id || room.offer) return
  const h = room.hold
  if (h) {
    if (h.kind === 'drawOrder') return
    if (h.kind === 'payment')
      return make(
        'royalty',
        5,
        'Pipeline bill',
        'This payment is already settled.',
        'Each connected group charges separately before the draw.',
        'continue',
      )
    if (h.kind === 'card' && room.card?.event) {
      const event = eventRegistry.find((e) => e.id === room.card?.event)
      if (
        event &&
        room.config?.expansion &&
        room.config.events[event.id]?.enabled &&
        (!event.dependency || room.config[event.dependency])
      )
        return make(
          event.id,
          9,
          event.name,
          event.description,
          'This event replaces a normal draw. Review the result to continue.',
          'continue',
        )
    }
    if (h.kind === 'drill' && room.strikes.at(-1)?.outcome !== 'dry')
      return make(
        'strike',
        3,
        'Oil discovered',
        'This well now counts towards production.',
        'All depths earn the same base rate on a royalty card.',
        'continue',
      )
    if (h.kind === 'card' && room.card?.purchase)
      return make(
        'permission',
        1,
        'Land for sale',
        'A sale is optional after drilling.',
        'Finish the required steps on the Wildcat first.',
        'continue',
      )
    return
  }
  if (room.phase === 'debt')
    return make(
      'debt',
      6,
      'Bill due',
      'Review the unpaid obligation.',
      'Pay if you can. You can negotiate a sale to raise cash before declaring bankruptcy.',
      'pay',
      true,
    )
  if (room.phase === 'fine')
    return make(
      'fine',
      3,
      'No open sites',
      'The no-site charge is ' + money(noSiteFee) + '.',
      'Review your balance before settling the bill.',
      'pay-fine',
      true,
    )
  if (room.phase === 'land' || room.phase === 'purchase') {
    const selected = target && boardFor(room).plots[target.plot - 1]
    const available = boardFor(room).plots.filter((p) => !room.closed.includes(p.id) && !owner(room, p.id))
    if (!available.length) return
    if (selected && available.includes(selected))
      return make(
        'price',
        1,
        'Plot ' + selected.id,
        selected.price / 1000 + ' sites cost ' + money(selected.price) + '.',
        (me.cash ?? 0) < selected.price
          ? 'You cannot afford this plot.'
          : (me.cash ?? 0) - selected.price < drillPrice.dry
            ? 'This leaves less than one dry-hole bill.'
            : 'Oil is never guaranteed.',
        'buy',
      )
    return make(
      'land',
      1,
      'Choose land',
      room.phase === 'land' ? 'Choose an opening property.' : 'You may buy one available plot or skip.',
      'Each site adds $1,000 to the price. Check your remaining cash.',
      'buy',
      room.phase === 'land',
    )
  }
  if (room.phase === 'draw')
    return make(
      'draw',
      2,
      'Wildcat',
      'Draw to reveal your actions.',
      'Apply the card from top to bottom. Review the result before pressing Continue.',
      'draw',
      true,
    )
  if (room.phase === 'drill' && openSites(room, id).length)
    return make(
      'drill',
      3,
      'Drilling',
      'Choose an open site on your land.',
      'A dry hole costs ' + money(drillPrice.dry) + ' before discounts and produces nothing.',
      'drill',
      true,
    )
  if (room.phase === 'declare')
    return make(
      'declare',
      3,
      'Commitment',
      'Declare how many wells to drill.',
      'You must finish that number even after a dry hole.',
      'declare-1',
      true,
    )
  if (['fire', 'removePipes'].includes(room.phase))
    return make(
      'fire',
      4,
      'Fire damage',
      'Resolve the marked losses before ending your turn.',
      'Capped wells never produce again. Unsupported lines are removed.',
      room.phase === 'fire' ? 'fire' : 'remove-pipes',
      true,
    )
  if (
    room.phase === 'end' &&
    (me.cash ?? 0) >= pipePrice &&
    me.plots.some(
      (from) =>
        room.pipes.filter((p) => p.from === from).length < 3 &&
        boardFor(room).plots.some((to) => canPipe(room, from, to.id)),
    )
  )
    return make(
      'pipeline',
      5,
      'Pipeline available',
      'You can build a line for ' + money(pipePrice) + '.',
      'Check the destination wells and projected payments under Pipelines.',
      'pipe',
    )
}
