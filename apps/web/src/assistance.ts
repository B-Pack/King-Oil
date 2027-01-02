import {
  bidStep,
  offerPacing,
  refineryPrice,
  contractDiscount,
  refiningBonus,
  boardFor,
  canPipe,
  drillPrice,
  drawsAgain,
  landAvailable,
  surveyFields,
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
    case 'transfer':
      return cost(action.loan ? 'Offer a loan' : 'Send a permanent gift', action.amount)
    case 'borrow':
      return cost('Request a bank loan', action.amount)
    case 'repay':
      return cost('Repay principal', action.amount)
    case 'buyBack':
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
// The first twelve chapters keep their original deep links. Optional chapters
// use the same order as the enabled deck and mechanics on this table.
const eventAdvice = {
  boom: 'The bonus applies to production draws across the table. A pipeline invoice stays at its agreed rate.',
  grant: 'The subsidy goes into cash immediately. You can keep it for a later drill or bill.',
  technology:
    'Only the next drill uses the discount. A second technology card refreshes it. Unused savings do not turn into cash.',
  discovery: 'A free survey never reserves vacant land. Review saved readings in Properties.',
  rebate:
    'Check the bank reserve before counting on the full rebate. An unpaid balance counts at scoring but cannot pay bills.',
  shortage: 'Check the region of each producing well. Only wells there earn extra production royalties.',
  crash:
    'Production income falls while drilling costs and pipeline invoices stay the same. Keep enough cash for the next bill.',
  failure: 'Review your cash after repairs. If the bill is outstanding, settle it before drawing again.',
  inspection:
    'Count each outgoing line, including idle and parallel lines. Incoming lines cost you nothing on this card.',
  moratorium:
    'Check other regions for open sites. If the suspension alone blocks every remaining site, the no-site fine is waived.',
}
type Lesson = { id: string; title: string; text: string[]; tip: string }
export function lessons(room: Snapshot | null): Lesson[] {
  const c = room?.config
  if (!c) return []
  const cards = gamePlan(c, Math.max(2, room.seats.length)).cards
  const list: Lesson[] = []
  for (const e of eventRegistry) {
    const copies = cards.filter((card) => card.event === e.id)
    if (!copies.length) continue
    const value = copies[0].value ?? 0
    const amount = e.unit.startsWith('$') ? money(value) + e.unit.slice(1) : e.unit ? value + e.unit : ''
    const scope =
      e.target === 'region'
        ? 'Region of the drawing company’s first holding, or region 1 without land'
        : e.target === 'global'
          ? 'All companies'
          : 'Drawing company'
    const duration =
      e.duration === 'circuit'
        ? 'One circuit. Check the displayed final turn. Repeat effects on the same target refresh the duration.'
        : e.duration === 'next drill'
          ? 'Until the next drill.'
          : 'Resolved on this draw.'
    list.push({
      id: e.id,
      title: e.name,
      text: [
        scope + ' · ' + copies.length + ' of ' + cards.length + ' cards' + (amount ? ' · ' + amount : ''),
        e.description + ' ' + duration,
        drawsAgain(e.id)
          ? 'Press Continue, settle any bill, then draw another Wildcat on this turn. Pipeline inspection is the only event that ends your draw.'
          : 'Review the result and press Continue. Settle any debt. This card allows no drilling or land purchase.',
      ],
      tip: (drawsAgain(e.id) ? 'Draw again after Continue. ' : '') + eventAdvice[e.id],
    })
  }
  const add = (id: string, title: string, rule: string, tip: string) =>
    list.push({ id, title, text: [rule], tip })
  if (c.surveys)
    add(
      'survey',
      'Geological surveys',
      'On your regular turn, choose your own or vacant land in Properties, or select a vacant plot during an optional land purchase. A survey costs ' +
        money(c.surveyPrice) +
        ' and leaves the purchase up to you. Opening picks and auctions do not allow surveys. You need at least four open sites outside any drilling suspension. Each company gets one report per plot.' +
        (cards.some((card) => card.event === 'discovery')
          ? ' On Geological discovery, choose your own or vacant land for free, or skip. This counts toward the same report limit. Draw again either way.'
          : '') +
        ' Only your company sees the report. A stronger signal suggests more oil across the plot, but a dry hole is still possible. A weaker signal can still hide oil. Neither reveals a site or depth.',
      'A survey can help you compare plots. Save enough cash to buy the land afterward.',
    )
  if (c.market && cards.some((card) => ['boom', 'crash', 'shortage'].includes(card.event ?? '')))
    add(
      'market',
      'Dynamic oil market',
      'Active percentages add together on eligible production royalties. The total cannot drop below zero. Regional effects use groups of 18 plots.',
      'Market events affect production draws. Check the active modifiers before estimating income.',
    )
  if (c.agreements)
    add(
      'agreement',
      'Pipeline agreements',
      'In Pipelines either owner can propose a one-time fee from the destination owner to the source. Counter, decline or accept in private. Each future bill drops by ' +
        money(contractDiscount) +
        ' per producing destination well. Changing either owner or the line count ends the deal without a refund.',
      'Divide the fee by the savings per bill to estimate how many bills it takes to break even.',
    )
  if (c.refineries)
    add(
      'refinery',
      'Regional refineries',
      'Build for ' +
        money(refineryPrice) +
        ' on a connected plot. The hub and direct neighbours in the same 18-plot region earn ' +
        money(refiningBonus) +
        ' extra per producing well on royalty draws. Idle lines count, bonuses never stack and a disconnected plant goes dormant. It follows the land and has no separate scoring value. Parallel lines to one plot add no extra coverage. At current rates, two newly covered wells of your own recover the cost after ' +
        Math.ceil(refineryPrice / (2 * refiningBonus)) +
        ' royalty draws, while ten need only ' +
        Math.ceil(refineryPrice / (10 * refiningBonus)) +
        '. Each company collects only on its own royalty draws. Pipeline bills do not increase.',
      'Late in the game, compare the break-even draw count with the royalty cards you expect to draw. Competitors keep the bonus on their own wells.',
    )
  if (c.computerOffers)
    add(
      'computerOffers',
      'Computer offers',
      'A computer can try to buy drilling land or sell a plot to cover a bill.' +
        (c.agreements ? ' It can also offer an upfront fee for lower future pipeline bills.' : '') +
        ' You can receive at most one new offer ' +
        (offerPacing(c).interval === 1 ? 'per round' : 'every ' + offerPacing(c).interval + ' rounds') +
        ' across all computers. The same opponent must wait until round ' +
        (1 + offerPacing(c).repeat) +
        ' to approach you again after an offer in round 1. Review, decline or counter within ' +
        offerPacing(c).seconds +
        ' seconds. A counter commits you if accepted. The timer keeps running through counters and help. A table pause freezes it. Expiry cancels the deal. Skip computers prevents new approaches while skipping. Turn off new computer offers for your seat in Settings. This leaves an open offer in place. Turn history keeps your last eight outcomes private. Completed sales and agreements remain public.',
      'Review the change to your cash and pipeline commitments. A counteroffer can be accepted immediately.',
    )
  if (c.portfolios)
    add(
      'portfolio',
      'Portfolio acquisitions',
      'Select All properties in Private trade when the seller owns at least two plots. One price transfers all holdings, wells and outgoing lines. The seller stays in play.',
      'Check the projected pipeline totals. Lines between plots with the same owner stop earning until ownership separates.',
    )
  if (c.teamSize)
    add(
      'team',
      'Company teams',
      'Seats rotate across equal teams of ' +
        c.teamSize +
        '. Cash, land and debts stay separate. Only solvent members contribute to the team score. Everyone on a team shares its place. Last team standing wins immediately. ' +
        victoryLabel(c) +
        '.',
      'On Company, human teammates on separate devices can share one private signal each per round. Signals never commit a move. Computer teammates pass when your team leads an auction and avoid building lines that bill your team. Keep cash for your own bills.',
    )
  if (c.teamGifts)
    add(
      'gift',
      'Team transfers',
      'On Company, send a solvent teammate cash in $500 steps once during your regular turn outside debt settlement. The amount is public and transfers are permanent. With public balances, a computer may send up to $6,000 to help cover a teammate’s pipeline bills and one drill.',
      'A transfer moves existing cash. It cannot increase combined team worth.',
    )
  if (c.planning)
    add(
      'planning',
      'Private action plans',
      'Prepare up to six actions under Company. Plan a drill by site or choose just the plot and select a site later. Confirm each action on your turn. The server rechecks permissions, funds and ownership. Plans clear on reload, departure or a device handoff.',
      'Queue alternatives. Planning a purchase never reserves land.',
    )
  if (c.planSeconds && !room?.passPlay)
    add(
      'window',
      'Simultaneous planning',
      'Each regular round starts with ' +
        c.planSeconds +
        ' seconds of private preparation on separate devices. Play then follows normal turn order. Earlier legal purchases take priority. The window does not spend cash, claim a plot or use the first turn timer.',
      'Use the countdown to compare alternatives. Help does not stop the clock.',
    )
  if (c.autoBid)
    add(
      'autoBid',
      'Maximum bids',
      'Set a private ceiling even before your bidding window. Only your own window can trigger your next raise. Automatic raises stop at that limit or your available cash. Passing closes bidding for this plot.',
      'Budget for pipeline costs as well as the winning bid.',
    )
  if (c.turnSeconds)
    add(
      'clock',
      'Timed turns',
      'Each turn lasts up to ' +
        c.turnSeconds +
        ' seconds. Expiry settles committed costs and skips optional actions. Another player can pause the turn timer. A pending debt sale also pauses it.',
      'Read detailed rules between turns. Opening help or making a voluntary trade does not extend the deadline.',
    )
  if (room?.solo)
    add(
      'solo',
      'Leaving a solo game',
      'Settings → Back to home keeps the save. End solo game permanently discards it on every device after confirmation. No result is scored.',
      'Use Pause for a short break and Back to home to resume later.',
    )
  return list
}
export function activeTips(room: Snapshot | null) {
  return [...tipLibrary, ...lessons(room).map((l, i) => ({ page: 12 + i, text: l.title + ' · ' + l.tip }))]
}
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
        e.description +
        (drawsAgain(e.id) ? ' Draw again this turn.' : '')
      )
    })
  const { sites, plots } = boardFor(plan)
  const rules = [
    c.teamSize
      ? 'Equal teams of ' +
        c.teamSize +
        ' in rotating seat order. Separate finances. Solvent members contribute to the team score. ' +
        (c.teamGifts ? 'One optional teammate payment per turn.' : 'No teammate transfers.')
      : '',
    c.planSeconds && !room?.passPlay
      ? 'Everyone can plan privately for ' +
        c.planSeconds +
        ' seconds before each round. Turn order settles competing plans.'
      : '',
    c.computerOffers
      ? 'Computers may initiate private offers. One ' +
        offerPacing(c).seconds +
        '-second window covers the negotiation.'
      : '',
    c.finance ? 'Experimental loans, gifts and bankruptcy recovery in Bank.' : '',
    c.surveys
      ? 'On a regular turn, survey owned or vacant land once per plot with at least four open sites for ' +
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
    c.teamSize
      ? 'Teams of ' +
        c.teamSize +
        '. Independent finances. ' +
        (c.teamGifts ? 'One voluntary transfer per turn.' : 'Transfers disabled.')
      : '',
    c.planSeconds && !room?.passPlay ? c.planSeconds + ' seconds of private planning before each round.' : '',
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
        (events.length ? ' Follow each event’s instructions. Cards marked Draw again keep your turn.' : ''),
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
      (c.finance
        ? 'Sell land or borrow to cover debt. Use Bank to recover after bankruptcy. '
        : 'Sell land to pay debts or face elimination. ') +
        'Auctions start at ' +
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
  function lesson(key: string, control?: string) {
    const topics = lessons(room)
    const index = topics.findIndex((t) => t.id === key)
    const entry = topics[index]
    if (entry) return make(key, 12 + index, entry.title, entry.tip, entry.text.join(' '), control)
  }
  if (room.planUntil) return lesson('window')
  if (room.offer?.replyBy) return lesson('computerOffers')
  if (room.offer?.routeTo) return lesson('agreement')
  if (room.offer?.plots) return lesson('portfolio')
  if (room.auction && !room.hold) {
    if (room.auction.bidder !== id) return
    return make(
      'auction',
      6,
      'Auction',
      'Bid or pass before time runs out.',
      room.pipes.length
        ? 'Compare today’s receipts and bills with the green amounts if you win. Passing lasts for this lot.'
        : 'Open Lot finances for past production and cash after bidding. Passing lasts for this lot.',
      'bid',
      true,
    )
  }
  if (room.active !== id || room.offer) return
  const h = room.hold
  if (h) {
    if (h.kind === 'drawOrder') return
    if (h.kind === 'refinery' || h.kind === 'agreement' || h.kind === 'gift')
      return lesson(h.kind, 'continue')
    if (h.kind === 'payment' && !h.fromPlot && room.config?.finance)
      return make(
        'interest',
        6,
        'Bank interest',
        'This payment is settled.',
        'Repay principal in Bank to lower future bills.',
        'continue',
      )
    if (h.kind === 'payment')
      return make(
        'royalty',
        5,
        'Pipeline bill',
        'Review the settled routes, then continue to your draw.',
        'Open a pipeline payment in Bank or History to trace its route and check the rate.',
        'continue',
      )
    if (h.kind === 'card' && room.card?.event) {
      return lesson(room.card.event, h.freeSurvey ? 'free-survey' : 'continue')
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
    if (h.kind === 'card' && room.card?.purchase && landAvailable(room))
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
    if (room.phase === 'purchase' && room.config?.surveys) {
      const price = room.config.surveyPrice
      const eligible = surveyFields(room, id, room.surveys)
      if (!selected && room.surveys?.some((s) => available.some((p) => p.id === s.plot))) {
        const tip = lesson('survey')
        if (tip)
          return {
            ...tip,
            title: 'Compare plots',
            text: 'Select a surveyed plot to see its private reading again at no charge.',
            detail: 'A stronger signal still leaves a risk of dry holes.',
          }
      }
      const canSurvey = selected
        ? available.includes(selected) && eligible.has(selected.id)
        : available.some((p) => eligible.has(p.id))
      if (canSurvey && (me.cash ?? 0) >= price) {
        const tip = lesson('survey', selected ? 'survey-before-buy' : undefined)
        if (tip)
          return {
            ...tip,
            title: 'Before you buy',
            text: selected
              ? 'Survey plot ' +
                selected.id +
                (price ? ' for ' + money(price) : ' for free') +
                ' to check its oil potential.'
              : 'You can survey eligible vacant plots before deciding.',
            detail: 'A survey covers the whole plot. Oil is never guaranteed.',
          }
      }
    }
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
      room.phase === 'land'
        ? 'Choose an opening property.' + (room.config?.surveys ? ' Surveys unlock on regular turns.' : '')
        : 'You may buy one available plot or skip.',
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
      'In Pipelines, preview the connection in 3D and check payments before buying.',
      'pipe',
    )
}
