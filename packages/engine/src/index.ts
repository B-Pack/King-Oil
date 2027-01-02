import { computerContacts, recordNegotiation, startNegotiation } from './negotiation'
export { computerContacts }
export { auctionProduction, companyFinance, financialAwards } from './accounts'
export { setOfferMute } from './negotiation'
import { finance, insolvency } from './finance'
import { handoff, takeSeat } from './handoff'
import {
  drawsAgain,
  drillDuration,
  bankTerms,
  landAvailable,
  rosterTeams,
  teamNumber,
  boardFor,
  bidStep,
  canPipe,
  capacity,
  extensionMs,
  fireLoss,
  inactivityFee,
  noSiteFee,
  openSites,
  suspended,
  surveyFields,
  owner,
  pipePrice,
  refineryPrice,
  refineryReach,
  contractDiscount,
  plotOfSite,
  routes,
  startingCash,
  wells,
} from '@king/config'
import { personalities, playerColours, type Debt, type Hold, type Offer, type Preview } from '@king/protocol'
import { recordActivity } from './activity'
import { boardChange } from './replay'
import { bidDuration, checkTarget, openTurn, updateClocks } from './circuit'
import { drillingCost, productionAward, recordProduction, resolveEvent, survey } from './events'
import {
  bank,
  changeOwner,
  check,
  finish,
  frame,
  host,
  money,
  post,
  configureLobby,
  prepareTable,
  shuffle,
  type Game,
  type Player,
  type Move,
  type Context,
  type Posting,
} from './state'
export { chooseBotAction } from './bot'
export { openRoom, upgrade, host, RuleError, type Context, type Game, type Move, type Posting } from './state'

function computerOptions(move: Extract<Move, { type: 'addBot' | 'setBot' }>, current?: Player) {
  check(['easy', 'medium', 'hard'].includes(move.difficulty), 'Invalid computer difficulty.')
  // Changing difficulty alone preserves the existing style, including for older clients.
  const personality = move.personality ?? current?.personality ?? 'classic'
  check(personalities.includes(personality), 'Invalid computer personality.')
  return { bot: move.difficulty, personality: personality === 'classic' ? undefined : personality }
}

function activePlayer(game: Game, actor: string) {
  const p = game.seats.find((s) => s.id === actor && !s.eliminated)
  check(p && game.active === actor, 'Wait for your turn.')
  return p
}
function vacant(game: Game, plot: number) {
  check(game.phase === 'land' || game.phase === 'purchase', 'Land sales are closed.')
  const property = boardFor(game).plots.find((p) => p.id === plot)
  check(property, 'Unknown plot.')
  check(!game.closed.includes(plot) && !owner(game, plot), 'That plot is already owned or retired.')
  return property
}
function available(game: Game, p: Player, id: string) {
  check(game.phase === 'drill' && game.remaining > 0, 'Declare how many sites to drill first.')
  const site = boardFor(game).sites.find((s) => s.id === id)
  check(site && p.plots.includes(site.plot), 'Choose a socket on your own plot.')
  check(!game.strikes.some((s) => s.siteId === id), 'That socket is already drilled.')
  check(!suspended(game, site.region), 'Drilling is suspended in this region.')
  return site
}
export function validatePreview(game: Game, actor: string, t: NonNullable<Preview>) {
  const p = activePlayer(game, actor)
  check(!game.paused && !game.hold && !game.offer, 'Preview unavailable.')
  if (t.siteId !== undefined) {
    if (game.phase === 'fire') {
      check(
        p.plots.includes(t.plot) &&
          game.strikes.some(
            (s) =>
              s.siteId === t.siteId && plotOfSite(s.siteId) === t.plot && !s.capped && s.outcome !== 'dry',
          ),
        'Choose a producing well.',
      )
    } else check(available(game, p, t.siteId).plot === t.plot, 'Wrong plot.')
  } else if (game.phase === 'land' || game.phase === 'purchase') vacant(game, t.plot)
  else check(p.plots.includes(t.plot), 'Choose your own plot.')
}

function tradeCheck(game: Game, o: Offer) {
  const seller = game.seats.find((p) => p.id === o.seller && !p.eliminated)
  const buyer = game.seats.find((p) => p.id === o.buyer && !p.eliminated)
  check(
    seller && buyer && seller !== buyer && seller.plots.includes(o.plot),
    'Check both parties and ownership.',
  )
  check(
    Number.isSafeInteger(o.price) && o.price > 0 && o.price % 500 === 0,
    'Use a positive multiple of $500.',
  )
  check(game.active === seller.id || game.active === buyer.id, 'Only the active company can open a trade.')
  if (o.plots) {
    check(
      game.config?.portfolios && ['tycoon', 'sandbox'].includes(game.config.preset),
      'Portfolio trades are disabled.',
    )
    check(
      o.plots.length > 1 &&
        o.plots.length === seller.plots.length &&
        o.plots.every((p, i) => seller.plots[i] === p),
      'The portfolio has changed.',
    )
  }
  if (game.phase === 'debt') check(seller.id === game.active, 'Raise cash by selling your property.')
  else if (seller.id === game.active)
    check(
      openSites(game, seller.id).filter((s) => !o.plots && s.plot !== o.plot).length >= game.remaining,
      'Finish your declared drills first.',
    )
  return { buyer, seller }
}
function rateRoute(game: Game, from: number, to: number) {
  check(game.config?.agreements, 'Pipeline agreements are disabled.')
  const line = routes(game).find((r) => r.from === from && r.to === to)
  check(line && !line.idle && !line.contracted, 'Choose an active route without an agreement.')
  return line
}
function rateFee(game: Game, offer: Offer, actor: string, price: number) {
  check(Number.isSafeInteger(price) && price > 0 && price % bidStep === 0, 'Use a positive $500 increment.')
  if (actor === offer.buyer)
    check(game.seats.find((s) => s.id === actor)!.cash >= price, 'Insufficient cash.')
}
const business = ['draw', 'declare', 'drill', 'purchase', 'end']
const supported = (g: Game, plot: number) =>
  Math.max(0, g.pipes.filter((p) => p.from === plot).length - capacity(wells(g, plot)))
const production = (g: Game, p: Player) => p.plots.reduce((n, id) => n + wells(g, id), 0)
const fee: Debt = { amount: noSiteFee, category: 'fee', plot: null, to: bank }

function clockwise(seats: Player[], after: string) {
  const i = seats.findIndex((s) => s.id === after) + 1
  return seats.slice(i).concat(seats.slice(0, i))
}

// Keep the same circular order through every raise, even if the highest
// bidder changes. Each group starts clockwise from the bankrupt owner.
function nextBidder(seats: Player[], bankrupt: string, auction?: Game['auction']) {
  const players = clockwise(seats, bankrupt).filter((s) => !s.eliminated)
  const order = [...players.filter((s) => !s.bot), ...players.filter((s) => s.bot)]
  if (!auction?.bidder) return order[0]
  return clockwise(order, auction.bidder).find(
    (s) => s.id !== auction.leader && !auction.passed.includes(s.id),
  )
}

// No strategy or secret outcome is consulted on a forfeit. Fire still
// destroys the required wells and any lines they can no longer support.
function resolveFireLosses(game: Game, p: Player) {
  if (game.phase === 'fire') {
    const producing = game.strikes.filter(
      (s) => !s.capped && s.outcome !== 'dry' && p.plots.includes(plotOfSite(s.siteId)),
    )
    const losses = producing
      .sort((a, b) => a.siteId.localeCompare(b.siteId, 'en', { numeric: true }))
      .slice(0, fireLoss(producing.length))
    for (const well of losses) well.capped = true
    game.events.push(p.name + ' lost wells ' + losses.map((s) => s.siteId).join(', ') + ' to fire.')
  }
  for (const plot of p.plots) {
    const excess = supported(game, plot)
    if (!excess) continue
    const removed = game.pipes.filter((line) => line.from === plot).slice(-excess)
    game.pipes = game.pipes.filter((line) => !removed.includes(line))
    game.events.push(p.name + ' lost ' + excess + ' unsupported ' + (excess === 1 ? 'line.' : 'lines.'))
  }
}

// Join order is stable across the random opening draw, transfers and bankruptcy.
export function tableAdmin(game: Game) {
  if (!game.solo && !game.passPlay) return game.seats.find((s) => !s.bot)?.id
}

export function canSkipTurn(game: Game, actor: string) {
  return (
    tableAdmin(game) === actor &&
    actor !== game.active &&
    !game.config?.turnSeconds &&
    !game.inactivity &&
    game.idleDeadline === undefined &&
    !game.paused &&
    !game.planUntil &&
    !game.auction &&
    game.phase !== 'lobby' &&
    game.phase !== 'finished' &&
    game.seats.some((s) => s.id === game.active && !s.bot && !s.eliminated)
  )
}

// Only the active player can confirm a reveal. Forfeits settle a whole
// turn instead and cannot choose any optional action for that player.
export function apply(input: Game, actor: string, move: Move, ctx: Context) {
  // Histories, activity rows, setup, cards and pipes are immutable. Copy
  // strike records only for actions that may permanently cap a well.
  const forfeiting = move.type === 'timeout' || move.type === 'skipTurn'
  const { history, activity, config, deck, strikes, pipes, productionBook, ...mutable } = input
  const game: Game = {
    ...structuredClone(mutable),
    history: history.slice(),
    productionBook,
    activity,
    config,
    deck,
    pipes: pipes.slice(),
    strikes: move.type === 'fire' || forfeiting ? strikes.map((s) => ({ ...s })) : strikes.slice(),
  }
  const { seats, phase, auction, hold } = game
  const entries: Posting[] = []
  const pay = (from: string, charge: Debt) => {
    const turn = forfeiting && game.turn === input.turn ? input.turn : undefined
    post(game, entries, from, charge, turn)
  }
  const say = (message: string) => game.events.push(message)
  const wait = (kind: Hold['kind'], message: string, extra: Partial<Hold> = {}) => {
    game.hold = { kind, message, at: ctx.at, ...extra }
    say(message)
  }
  const me = seats.find((p) => p.id === actor && !p.eliminated)
  const current = () => activePlayer(game, actor)
  function next(p: Player) {
    const order = clockwise(seats, p.id).filter((s) => !s.eliminated)
    // A returning company joins the next complete round.
    return order.find((s) => game.roundRemaining?.includes(s.id)) ?? order[0]
  }
  function afterDrills() {
    game.phase = game.card?.purchase && landAvailable(game) ? 'purchase' : 'end'
  }
  function charge(p: Player, bill: Debt) {
    if (p.cash < bill.amount) {
      game.phase = 'debt'
      game.debt = { ...bill }
      say(p.name + ' must raise cash or declare bankruptcy.')
      return false
    }
    pay(p.id, bill)
    return true
  }
  function award(p: Player, due: number, category: 'royalty' | 'depletion' | 'event', description = '.') {
    const amount = Math.min(game.bank, due)
    if (amount) pay(bank, { to: p.id, amount, category, plot: null })
    p.unpaid += due - amount
    return (
      p.name +
      ' collected ' +
      money(amount) +
      description +
      (due > amount ? ' Unpaid award ' + money(due - amount) + '.' : '') +
      (!game.bank ? ' The bank is empty.' : '')
    )
  }
  function settle(p: Player) {
    game.phase = 'draw'
    if (game.queue[0]?.category === 'interest') {
      const bill = game.queue.shift()!
      if (charge(p, bill)) wait('payment', p.name + ' paid ' + money(bill.amount) + ' in bank interest.')
      return
    }
    // Keep the turn-entry terms for the statement even after a sale to cover debt.
    // Stop at the first shortfall. Later invoices stay queued in their original order.
    if (!game.queue.length && !game.pipelineBills) return
    const bills = (game.pipelineBills ??= game.queue.slice())
    while (game.queue.length) {
      if (!charge(p, game.queue.shift()!)) return
    }
    const total = bills.reduce((sum, bill) => sum + bill.amount, 0)
    wait('payment', p.name + ' paid ' + money(total) + ' in pipeline charges.', {
      plot: bills[0].plot!,
      fromPlot: bills[0].fromPlot,
    })
  }
  function begin(p: Player) {
    // A final lot or a timeout can complete a target without another
    // player action. Decide it before opening the next set of invoices.
    if (!game.bank) return finish(game, 'bank')
    checkTarget(game)
    if (game.report) return
    const previousRound = game.round
    if (!openTurn(game, p.id, ctx.at)) return
    game.active = p.id
    game.card = null
    game.remaining = 0
    game.nextTurn = null
    say(p.name + ' begins turn ' + game.turn + '.')
    // Freeze gross obligations at turn entry. A later sale cannot forgive a
    // due invoice. New ownership applies to subsequent turns.
    game.queue = routes(game)
      .filter((r) => r.target === p.id && r.amount > 0)
      .map((r) => ({
        category: 'payment',
        plot: r.to,
        fromPlot: r.from,
        to: r.source,
        amount: r.amount,
        count: r.count,
        rate: r.rate,
        wells: r.wells,
      }))
    const credit = game.loans?.find((l) => l.borrower === p.id && l.lender === bank)
    if (credit)
      game.queue.unshift({
        category: 'interest',
        to: bank,
        plot: null,
        amount: bankTerms(credit.principal).due,
      })
    if (game.config?.planSeconds && game.round !== previousRound && !game.passPlay) {
      game.phase = 'draw'
      game.planUntil = ctx.at + game.config.planSeconds * 1000
      say('Private planning for round ' + game.round + '.')
    } else settle(p)
  }
  function noSites(p: Player) {
    // If undrilled sockets still exist and a temporary regional ban is
    // the only reason they cannot be used, waive the no-sites fine.
    if (
      game.modifiers?.some((m) => m.id === 'moratorium') &&
      openSites({ ...game, modifiers: [] }, p.id).length
    ) {
      game.waivedTurn = game.turn
      say('Drilling is suspended on the remaining sites. No fine is due.')
      afterDrills()
      return
    }
    game.phase = 'fine'
    say(p.name + ' has no open sites and owes a ' + money(noSiteFee) + ' fine.')
  }
  function finePaid(p: Player) {
    game.phase = 'fine'
    wait('fee', p.name + ' paid ' + money(noSiteFee) + ' for having no open sites.')
  }
  function afterCard(p: Player) {
    if (!game.bank) return finish(game, 'bank')
    if (game.card?.kind === 'event') {
      if (game.debt) game.phase = 'debt'
      else if (drawsAgain(game.card.event)) {
        game.card = null
        game.phase = 'draw'
        say(p.name + ' draws again this turn.')
      } else game.phase = 'end'
    } else if (game.card?.kind === 'fire') {
      if (production(game, p)) game.phase = 'fire'
      else {
        game.phase = 'end'
        say('No producing wells were lost.')
      }
    } else if (!openSites(game, p.id).length) noSites(p)
    else game.phase = 'declare'
  }
  function startLot(lots: number[], index: number) {
    delete game.maxBids
    if (index === lots.length) {
      game.auction = null
      // With a small custom starting balance, the opt-in inactivity
      // penalty can bankrupt an opening buyer before regular play.
      if (!game.turn) {
        const previous = seats.find((s) => s.id === (auction?.bankrupt ?? game.active))
        check(previous, 'Missing opening buyer.')
        game.phase = 'land'
        game.nextTurn = null
        afterPurchase(previous)
        return
      }
      begin(seats.find((p) => p.id === game.nextTurn)!)
      return
    }
    game.phase = 'auction'
    game.active = null
    const bankrupt = owner(game, lots[index])!.id
    game.auction = {
      lots,
      index,
      bankrupt,
      bidder: nextBidder(seats, bankrupt)!.id,
      bid: 0,
      leader: null,
      passed: [],
      deadline: ctx.at + bidDuration(game),
      pausedAt: null,
    }
    say('Plot ' + lots[index] + ' opens at ' + money(bidStep) + '.')
  }
  function closeLot() {
    check(auction && phase === 'auction', 'No auction.')
    const plot = auction.lots[auction.index]
    const winner = seats.find((p) => p.id === auction.leader)
    if (winner) pay(winner.id, { to: bank, amount: auction.bid, category: 'auction', plot })
    changeOwner(game, plot, winner)
    delete game.maxBids
    delete auction.bidder
    game.active = winner?.id ?? game.nextTurn
    if (winner) wait('lot', winner.name + ' won plot ' + plot + ' for ' + money(auction.bid) + '.', { plot })
    else wait('retire', 'No bids. Plot ' + plot + ' has closed permanently.', { plot })
  }
  function rotateBidder() {
    check(auction?.bidder && auction.bankrupt, 'Missing bidding order.')
    // A private limit authorizes only this lot, in normal order, one
    // increment at a time. An uncommitted seat always gets its full timer.
    let raises = 0
    for (;;) {
      const bidder = nextBidder(seats, auction.bankrupt, auction)
      const limit = bidder && game.maxBids?.[bidder.id]
      if (!bidder || limit === undefined) {
        if (raises) say('Automatic bidding reached ' + money(auction.bid) + '.')
        if (!bidder) return closeLot()
        auction.bidder = bidder.id
        auction.deadline = ctx.at + bidDuration(game)
        return
      }
      auction.bidder = bidder.id
      if (auction.bid + bidStep > Math.min(limit, bidder.cash)) {
        auction.passed.push(bidder.id)
      } else {
        auction.leader = bidder.id
        auction.bid += bidStep
        raises++
      }
    }
  }
  function afterPurchase(p: Player) {
    if (phase === 'purchase') {
      game.phase = 'end'
      return
    }
    const waiting = clockwise(seats, p.id).find(
      (s) => !s.eliminated && !s.plots.length && !game.openingSkipped?.includes(s.id),
    )
    if (waiting) {
      game.active = waiting.id
      return
    }
    delete game.openingSkipped
    const byPrice = new Map<number, Player[]>()
    for (const s of seats) {
      if (s.eliminated || !s.plots.length) continue
      const value = boardFor(game).plots[s.plots[0] - 1].price
      byPrice.set(value, [...(byPrice.get(value) ?? []), s])
    }
    const ranked = [...byPrice.entries()].sort(([a], [b]) => b - a).map(([, group]) => group)
    if (!ranked.length) return begin(next(p))
    const winner = ranked.find((group) => group.length === 1)?.[0] ?? ranked[0][ctx.random(ranked[0].length)]
    begin(winner)
  }
  // Old saves already paid for their strike. The pending timestamp is
  // also the exactly-once marker, consumed by the timer, skip or forfeit.
  function settleDrill(p: Player) {
    if (game.drillDueAt === undefined) return
    const strike = game.strikes.at(-1)
    check(strike && strike.seatId === p.id && hold?.kind === 'drill', 'No drilling bill.')
    delete game.drillDueAt
    charge(p, { to: bank, category: 'drill', plot: plotOfSite(strike.siteId), amount: strike.cost })
  }
  function advance(p: Player, h: Hold) {
    game.hold = null
    switch (h.kind) {
      case 'drawOrder':
        break
      case 'land':
        afterPurchase(p)
        break
      case 'drill':
        settleDrill(p)
        if (!game.debt && !game.remaining) afterDrills()
        break
      case 'payment':
        delete game.pipelineBills
        settle(p)
        break
      case 'fee':
        afterDrills()
        break
      case 'card':
        afterCard(p)
        break
      case 'gift':
      case 'refinery':
      case 'agreement':
      case 'pipe':
        break
      case 'sale':
        if (phase === 'declare' && !openSites(game, p.id).length) noSites(p)
        break
      case 'fire':
        game.phase = p.plots.some((id) => supported(game, id) > 0) ? 'removePipes' : 'end'
        break
      case 'lot':
      case 'retire':
        check(auction, 'Missing lot.')
        startLot(auction.lots, auction.index + 1)
        break
    }
  }

  function bankrupt(p: Player) {
    if (game.config?.finance) insolvency(game, p, pay)
    else if (p.cash) pay(p.id, { to: bank, amount: p.cash, category: 'bankruptcy', plot: null })
    if (game.contracts)
      game.contracts = game.contracts.filter((c) => !p.plots.includes(c.from) && !p.plots.includes(c.to))
    p.eliminated = true
    delete game.pipelineBills
    game.debt = null
    game.queue = []
    game.remaining = 0
    game.card = null
    say(p.name + ' ' + (forfeiting ? 'went bankrupt.' : 'declared bankruptcy.'))
    const teams = rosterTeams(seats, game.config?.teamSize)
    if (
      seats.filter((s) => !s.eliminated).length === 1 ||
      (teams.length && teams.filter((t) => seats.some((s) => !s.eliminated && t.includes(s.id))).length === 1)
    )
      finish(game, 'solvent')
    else {
      if (!game.bank) return finish(game, 'bank')
      game.nextTurn = next(p).id
      startLot([...p.plots], 0)
    }
  }

  function forfeit(p: Player) {
    // A lot result is between turns. Release it without charging the winner
    // or the next player. A depleted bank already decided the game.
    if (auction && hold) return advance(p, hold)
    if (!game.bank && phase !== 'land') {
      game.hold = null
      return finish(game, 'bank')
    }
    const penalty = move.type === 'timeout' && !game.config?.turnSeconds
    if (move.type === 'skipTurn') {
      const admin = seats.find((s) => s.id === actor)!
      say(admin.name + ' (admin) skipped ' + p.name + '’s turn.')
    } else
      say(
        p.name +
          (penalty ? ' forfeited the turn after five minutes of inactivity.' : ' ran out of turn time.'),
      )
    game.offer = null
    if (hold && phase !== 'land') advance(p, hold)
    game.hold = null
    if (game.phase === 'fire' || game.phase === 'removePipes') resolveFireLosses(game, p)

    // Pay committed bills first, including gross invoices still waiting for
    // confirmation. No drilling, trading or optional buying for an absent seat.
    delete game.pipelineBills
    const bills = game.debt ? [game.debt, ...game.queue] : [...game.queue]
    if (game.phase === 'fine') bills.push(fee)
    if (penalty) bills.push({ amount: inactivityFee, category: 'inactivity', plot: null, to: bank })
    game.debt = null
    game.queue = []
    for (const bill of bills) {
      if (p.cash < bill.amount) return bankrupt(p)
      pay(p.id, bill)
    }
    if (penalty) say(p.name + ' paid the ' + money(inactivityFee) + ' inactivity penalty.')
    if (phase === 'land') {
      if (!p.plots.length) (game.openingSkipped ??= []).push(p.id)
      afterPurchase(p)
    } else {
      // Only the unplayed part of the declaration lapses. The final
      // settlement includes every committed strike, fee and fire loss.
      game.remaining = 0
      game.phase = 'end'
      begin(next(p))
    }
  }

  check(phase !== 'finished', 'The game is over.')
  if (!game.paused && game.offer?.replyBy !== undefined && move.type !== 'timeout')
    check(ctx.at < game.offer.replyBy, 'This offer has expired.')
  if (
    !game.paused &&
    game.idlePausedAt === undefined &&
    move.type !== 'timeout' &&
    move.type !== 'settleDrill' &&
    game.idleDeadline !== undefined
  )
    check(ctx.at < game.idleDeadline, 'The turn has expired.')
  const seatedHuman = seats.some((s) => s.id === actor && !s.bot)
  const controlsTable = actor === host || ((game.solo || game.passPlay) && seatedHuman)
  if (game.passPlay) {
    check(actor === game.passPlay.seat || actor === 'system', 'Pass the device to the indicated player.')
    check(
      !game.passPlay.locked || move.type === 'takeSeat' || (actor === 'system' && move.type === 'timeout'),
      'Confirm the handoff first.',
    )
  }
  if (move.type === 'takeSeat') {
    takeSeat(game, actor, ctx.at)
  } else if (move.type === 'skipTurn') {
    check(
      canSkipTurn(game, actor) && move.seatId === game.active,
      'Only the first player can skip another human’s untimed turn.',
    )
    forfeit(activePlayer(game, move.seatId))
  } else if (move.type === 'skipBots') {
    check(
      (actor === host || seatedHuman) &&
        !game.paused &&
        !auction &&
        !game.offer &&
        seats.some((s) => s.id === game.active && s.bot),
      'You can only skip a computer turn during live play.',
    )
    game.skipping = true
  } else if (move.type === 'botSpeed') {
    check(controlsTable && seats.some((s) => s.bot), 'Only the host can set the computer pace.')
    check(move.speed === 'fast' || move.speed === 'normal', 'Invalid computer pace.')
    game.botSpeed = move.speed
  } else if (move.type === 'pauseTimer') {
    check(
      !game.paused &&
        game.idleDeadline !== undefined &&
        !game.auction &&
        me &&
        !me.bot &&
        actor !== game.active &&
        !!game.timerPausedBy !== move.paused,
      'Only another player can pause or resume the turn timer.',
    )
    if (move.paused) game.timerPausedBy = actor
    else delete game.timerPausedBy
  } else if (move.type === 'pause') {
    check(
      (controlsTable || (game.inactivity && seatedHuman)) &&
        (!move.paused ||
          game.solo ||
          actor !== game.active ||
          game.idleDeadline === undefined ||
          !!auction) &&
        phase !== 'lobby' &&
        game.paused !== move.paused,
      'You cannot pause or resume this table.',
    )
    if (auction && !hold) {
      if (move.paused) {
        check(ctx.at < auction.deadline, 'Bidding has closed.')
        auction.pausedAt = ctx.at
      } else {
        auction.deadline += ctx.at - (auction.pausedAt ?? ctx.at)
        auction.pausedAt = null
      }
    }
    if (game.offer?.replyBy !== undefined) {
      if (move.paused) game.offer.pausedAt = ctx.at
      else {
        game.offer.replyBy += ctx.at - (game.offer.pausedAt ?? ctx.at)
        delete game.offer.pausedAt
      }
    }
    if (game.planUntil) {
      if (move.paused) game.planPausedAt = ctx.at
      else {
        game.planUntil += ctx.at - (game.planPausedAt ?? ctx.at)
        delete game.planPausedAt
      }
    }
    game.paused = move.paused
  } else {
    check(!game.paused, 'Play is paused.')
    if (game.planUntil) {
      check(
        actor === 'system' && move.type === 'timeout' && ctx.at >= game.planUntil,
        'Private planning is still open.',
      )
      delete game.planUntil
      settle(seats.find((s) => s.id === game.active)!)
    } else if (move.type === 'timeout' && game.offer?.replyBy !== undefined) {
      check(actor === 'system' && ctx.at >= game.offer.replyBy, 'The offer is still open.')
      game.offer = null
    } else if (move.type === 'timeout') {
      const p = seats.find((s) => s.id === game.active)
      check(
        actor === 'system' &&
          (game.inactivity || game.config?.turnSeconds) &&
          game.idleDeadline !== undefined &&
          game.idlePausedAt === undefined &&
          ctx.at >= game.idleDeadline &&
          p &&
          !p.bot &&
          !p.eliminated,
        'No inactivity deadline has passed.',
      )
      forfeit(p)
    } else if (move.type === 'settleDrill') {
      check(
        actor === 'system' && game.drillDueAt !== undefined && ctx.at >= game.drillDueAt,
        'The rig is still drilling.',
      )
      settleDrill(activePlayer(game, game.active!))
    } else if (hold && move.type === 'freeSurvey') {
      const p = current()
      check(
        hold.kind === 'card' && hold.freeSurvey && game.card?.event === 'discovery',
        'No free survey is available.',
      )
      check(
        survey(game, p, ctx, move.plot, hold.at),
        'Choose an unsurveyed holding or vacant plot with at least four open sites.',
      )
      delete hold.freeSurvey
      hold.message = p.name + ' received a private survey.'
      say(hold.message)
    } else if (hold) {
      check(move.type === 'continue', 'The active player must press Continue.')
      advance(current(), hold)
    } else if (game.offer) {
      const offer = game.offer
      check(actor === offer.buyer || actor === offer.seller, 'A private negotiation is open.')
      if (move.type === 'cancelOffer') game.offer = null
      else {
        check(actor !== offer.by, 'Wait for the other party.')
        if (move.type === 'counter' || move.type === 'counterRate') {
          check(!offer.final, 'Accept or decline the final offer.')
          if (offer.replyBy !== undefined && me?.bot) offer.final = true
        }
        if (offer.routeTo) {
          const line = rateRoute(game, offer.plot, offer.routeTo)
          check(line.source === offer.seller && line.target === offer.buyer, 'The owners have changed.')
          if (move.type === 'counterRate') {
            rateFee(game, offer, actor, move.price)
            offer.price = move.price
            offer.by = actor
          } else {
            check(move.type === 'acceptRate', 'Review the pipeline terms first.')
            pay(line.target, {
              to: line.source,
              category: 'contract',
              amount: offer.price,
              plot: line.to,
              fromPlot: line.from,
            })
            ;(game.contracts ??= []).push({ from: line.from, to: line.to, count: line.count })
            game.offer = null
            wait(
              'agreement',
              'Pipeline ' +
                line.from +
                ' → ' +
                line.to +
                ' agreed at ' +
                money(line.rate - contractDiscount) +
                ' per well for ' +
                money(offer.price) +
                ' upfront.',
              { plot: line.to },
            )
          }
        } else if (move.type === 'counter') {
          check(!!move.portfolio === !!offer.plots, 'Review the full offer first.')
          offer.price = move.price
          offer.by = actor
          const { buyer } = tradeCheck(game, offer)
          if (actor === buyer.id) check(buyer.cash >= offer.price, 'Insufficient cash.')
        } else {
          check(move.type === (offer.plots ? 'acceptPortfolio' : 'accept'), 'Respond to the offer first.')
          const { buyer, seller } = tradeCheck(game, offer)
          pay(buyer.id, {
            to: seller.id,
            amount: offer.price,
            category: 'trade',
            plot: offer.plots ? null : offer.plot,
          })
          for (const id of offer.plots ?? [offer.plot]) changeOwner(game, id, buyer)
          game.offer = null
          wait(
            'sale',
            buyer.name +
              (offer.plots
                ? ' bought the portfolio of plots ' + offer.plots.join(', ')
                : ' bought plot ' + offer.plot) +
              ' from ' +
              seller.name +
              ' for ' +
              money(offer.price) +
              '.',
            { plot: offer.plot },
          )
        }
      }
    } else if (auction) {
      const lot = ' on plot ' + auction.lots[auction.index] + '.'
      if (move.type === 'expire') {
        check(actor === 'system' && ctx.at >= auction.deadline, 'The deadline has not passed.')
        if (auction.bidder) {
          auction.passed.push(auction.bidder)
          say(seats.find((s) => s.id === auction.bidder)!.name + ' ran out of time to bid' + lot)
          rotateBidder()
        } else closeLot()
      } else {
        check(ctx.at < auction.deadline, 'Bidding has closed.')
        const amount = auction.bid + bidStep
        check(me && !auction.passed.includes(actor), 'You cannot bid or pass.')
        if (move.type === 'maxBid') {
          check(game.config?.autoBid && auction.bidder, 'Automatic bidding is disabled.')
          check(
            Number.isSafeInteger(move.amount) &&
              move.amount % bidStep === 0 &&
              move.amount >= amount &&
              move.amount <= me.cash,
            'Choose a maximum in bid increments within your cash balance.',
          )
          ;(game.maxBids ??= {})[actor] = move.amount
        }
        // Queuing a ceiling cannot advance another bidder's window.
        if (move.type !== 'maxBid' || auction.bidder === actor) {
          check(actor !== auction.leader, 'You cannot bid or pass.')
          check(!auction.bidder || auction.bidder === actor, 'Wait for your bidding turn.')
          if (move.type === 'bid' || move.type === 'maxBid') {
            if (move.type === 'bid')
              check(
                move.amount === amount && amount <= me.cash,
                'Bid exactly the next amount with available cash.',
              )
            auction.leader = actor
            auction.bid = amount
            // Previously saved lots with a shared deadline keep that clock.
            if (!auction.bidder && auction.deadline - ctx.at <= extensionMs) auction.deadline += extensionMs
            say(me.name + ' bid ' + money(amount) + lot)
          } else {
            check(move.type === 'pass', 'The auction is in progress.')
            auction.passed.push(actor)
            say(me.name + ' passed' + lot)
          }
          if (auction.bidder) rotateBidder()
          else if (
            seats.every((s) => s.eliminated || s.id === auction.leader || auction.passed.includes(s.id))
          )
            closeLot()
        }
      }
    } else if (
      move.type === 'borrow' ||
      move.type === 'transfer' ||
      move.type === 'loanReply' ||
      move.type === 'withdrawLoan' ||
      move.type === 'repay' ||
      move.type === 'buyBack'
    ) {
      finance(game, actor, move, ctx, pay)
      if (!game.bank && !game.debt && !game.remaining) finish(game, 'bank')
    } else if (phase === 'lobby') {
      switch (move.type) {
        case 'configure':
          check(actor === host && !game.solo && !game.passPlay, 'Only the host may edit this lobby.')
          configureLobby(game, entries, move)
          say('The host updated the game settings. Review the rules before you ready up.')
          break
        case 'options':
          check(actor === host, 'Only the host may change game options.')
          check(
            ['easy', 'medium', 'hard'].includes(move.drilling) && typeof move.inactivity === 'boolean',
            'Invalid game options.',
          )
          game.drilling = move.drilling
          game.inactivity = move.inactivity
          break
        case 'setBot': {
          const computer = seats.find((s) => s.id === move.seatId && s.bot)
          check(actor === host && computer, 'Only the host may adjust computer opponents.')
          Object.assign(computer, computerOptions(move, computer))
          break
        }
        case 'addBot':
        case 'join': {
          const capacity = game.config?.maxPlayers ?? 4
          check(seats.length < capacity, 'This room is full.')
          let seat: Pick<Player, 'id' | 'name' | 'colour' | 'company' | 'mark' | 'bot' | 'personality'>
          if (move.type === 'join') {
            check(!game.solo || seats.length === 0, 'Solo games cannot be joined.')
            const { name, colour, company } = move
            check(playerColours.includes(colour), 'Choose a player colour.')
            seat = { id: actor, name, colour, company, mark: move.mark }
          } else {
            check(actor === host && ctx.newSeatId, 'Only the host may add computers.')
            check(seats.filter((s) => s.bot).length < capacity - 1, 'Leave a seat for a human player.')
            const options = computerOptions(move)
            // Keep the default red free for a joining player as long as possible.
            const palette = capacity <= 4 ? [] : playerColours.slice(4)
            const colour = (['white', 'yellow', 'blue', ...palette, 'red'] as const).find(
              (c) => !seats.some((s) => s.colour === c),
            )!
            const name = [
              'Tex',
              'Pearl',
              'Roy',
              'Belle',
              'Ada',
              'Beau',
              'Cora',
              'Dale',
              'Eli',
              'Fran',
              'Gus',
              'Hazel',
            ].find((n) => !seats.some((s) => s.name.toLowerCase() === n.toLowerCase()))!
            seat = { id: ctx.newSeatId(), name, colour, ...ctx.returningBot, ...options }
          }
          check(!seats.some((s) => s.id === seat.id), 'Already seated.')
          check(!seats.some((s) => s.colour === seat.colour), 'That colour is taken. Pick another.')
          check(!seats.some((s) => s.name.toLowerCase() === seat.name.toLowerCase()), 'That name is taken.')
          seats.push({ ...seat, ready: !!seat.bot, cash: 0, plots: [], eliminated: false, unpaid: 0 })
          pay(bank, {
            to: seat.id,
            amount: game.config?.startingCash ?? startingCash,
            category: 'allocation',
            plot: null,
          })
          break
        }
        case 'remove': {
          const leaving = seats.find((p) => p.id === move.seatId)
          check(actor === host && leaving, 'Only the host can remove a player in the lobby.')
          pay(leaving.id, { to: bank, amount: leaving.cash, category: 'return', plot: null })
          game.seats = seats.filter((s) => s !== leaving)
          break
        }
        case 'ready':
          check(me && !me.bot, 'Only human players in the lobby can ready up.')
          me.ready = move.ready
          break
        case 'start': {
          const firstHuman = seats.find((s) => !s.bot)
          check(firstHuman, 'At least one human player must join.')
          check(actor === host || firstHuman.id === actor, 'Only the host or first player can start.')
          check(
            seats.length >= 2 && seats.every((p) => p.ready && (p.bot || ctx.connected.has(p.id))),
            'All players must be connected and ready.',
          )
          const first = seats[ctx.random(seats.length)]
          game.inactivity =
            !game.config?.turnSeconds &&
            !!game.inactivity &&
            !game.solo &&
            seats.filter((s) => !s.bot).length >= 2
          game.active = first.id
          game.phase = 'land'
          game.deck = prepareTable(game, entries, ctx.random)
          wait('drawOrder', first.name + ' buys the first property. Continue clockwise.')
          break
        }
        default:
          check(false, 'Wait for the game to start.')
      }
    } else {
      const p = current()
      switch (move.type) {
        case 'buy': {
          const land = vacant(game, move.plot)
          check(phase !== 'land' || !p.plots.length, 'You already own a plot.')
          pay(actor, { amount: land.price, to: bank, category: 'land', plot: land.id })
          p.plots.push(land.id)
          wait('land', p.name + ' bought plot ' + land.id + ' for ' + money(land.price) + '.', {
            plot: land.id,
          })
          break
        }
        case 'draw': {
          check(phase === 'draw', 'You cannot draw now.')
          if (game.cursor >= game.deck.length) {
            game.deck = shuffle(
              ctx.random,
              game.config && game.config.preset !== 'classic' && game.deck.length ? game.deck : undefined,
            )
            game.cursor = 0
          }
          const card = (game.card =
            game.deck[game.config?.reshuffle === 'each' ? ctx.random(game.deck.length) : game.cursor++])
          if (card.purchase && !landAvailable(game)) game.card = { ...card, purchase: false }
          const n = production(game, p)
          if (card.kind === 'fire') {
            const loss = fireLoss(n)
            wait(
              'card',
              loss
                ? 'Fire! Choose ' + loss + ' of your ' + n + ' producing wells to cap.'
                : 'Fire! No producing wells to lose.',
            )
          } else if (card.kind === 'event') {
            const message = resolveEvent(game, p, card, ctx, charge, (due, category) =>
              award(p, due, category),
            )
            if (card.event === 'discovery') {
              const eligible = surveyFields(game, p.id, game.privateSurveys?.[p.id])
              if (eligible.size) wait('card', message, { freeSurvey: true })
              else wait('card', 'Geological discovery. No eligible plot. Draw again after Continue.')
            } else wait('card', message)
          } else if (card.kind === 'depletion') {
            wait('card', award(p, card.rate, card.kind, ' for depletion.'))
          } else {
            const { due, bonus, shares } = productionAward(game, p, card.rate)
            const detail = ' on ' + n + ' producing ' + (n === 1 ? 'well.' : 'wells.')
            const before = p.cash
            wait(
              'card',
              award(
                p,
                due,
                card.kind,
                detail + (bonus ? ' Includes ' + money(bonus) + ' in refining bonuses.' : ''),
              ),
            )
            if (!ctx.headless) recordProduction(game, p.id, p.cash - before, shares)
          }
          break
        }
        case 'survey': {
          check(game.config?.surveys && business.includes(phase), 'Surveys are unavailable right now.')
          const amount = game.config.surveyPrice
          check(amount <= p.cash, 'Insufficient cash.')
          check(
            survey(game, p, ctx, move.plot),
            'Choose an unsurveyed property with at least four open sites.',
          )
          if (amount) pay(actor, { to: bank, amount, category: 'survey', plot: move.plot })
          say(p.name + ' commissioned a private survey.')
          break
        }
        case 'declare': {
          check(phase === 'declare' && game.card, 'Draw a Wildcat first.')
          check(
            Number.isInteger(move.count) &&
              move.count >= 1 &&
              move.count <= Math.min(game.card.max, openSites(game, actor).length),
            'Invalid drill count.',
          )
          game.remaining = move.count
          game.phase = 'drill'
          say(p.name + ' committed to ' + move.count + (move.count === 1 ? ' drill.' : ' drills.'))
          break
        }
        case 'payFine':
          check(phase === 'fine', 'No fine to pay.')
          if (charge(p, fee)) finePaid(p)
          break
        case 'drill': {
          const site = available(game, p, move.siteId)
          const { cost: baseCost, outcome } = ctx.drill(site)
          const cost = drillingCost(game, p, baseCost)
          game.strikes.push({ siteId: site.id, seatId: actor, at: ctx.at, outcome, cost })
          game.remaining--
          const fast = p.bot ? game.botSpeed === 'fast' : move.fast
          game.drillDueAt = ctx.at + (fast ? drillDuration.fast : drillDuration.normal)
          wait(
            'drill',
            p.name +
              ' found ' +
              (outcome === 'dry' ? 'a dry hole' : outcome + ' oil') +
              ' at ' +
              site.id +
              ' · ' +
              money(cost) +
              (p.cash >= cost ? '' : ' due'),
            { plot: site.plot },
          )
          break
        }
        case 'end':
          check(phase === 'purchase' || phase === 'end', 'Finish the required steps first.')
          begin(next(p))
          break
        case 'gift': {
          const target = seats.find((s) => s.id === move.recipient && !s.eliminated && s.id !== actor)
          check(
            game.config?.teamGifts &&
              teamNumber(game, actor) &&
              target &&
              teamNumber(game, target.id) === teamNumber(game, actor),
            'Choose a solvent teammate.',
          )
          check(business.includes(phase) && game.giftTurn !== game.turn, 'One transfer per regular turn.')
          check(
            Number.isSafeInteger(move.amount) && move.amount > 0 && move.amount % bidStep === 0,
            'Use positive $500 steps.',
          )
          pay(actor, { to: target.id, amount: move.amount, category: 'gift', plot: null })
          game.giftTurn = game.turn
          wait('gift', p.name + ' transferred ' + money(move.amount) + ' to ' + target.name + '.')
          break
        }
        case 'proposeRate': {
          check(business.includes(phase), 'Negotiations are closed.')
          const line = rateRoute(game, move.from, move.to)
          check(actor === line.source || actor === line.target, 'Only the route owners can negotiate.')
          game.offer = {
            by: actor,
            plot: line.from,
            routeTo: line.to,
            buyer: line.target,
            seller: line.source,
            price: move.price,
          }
          rateFee(game, game.offer, actor, move.price)
          break
        }
        case 'refine': {
          check(
            game.config?.refineries && business.includes(phase) && p.plots.includes(move.plot),
            'Choose your own refinery site.',
          )
          check(
            !game.plants?.includes(move.plot) && refineryReach(game, move.plot).length,
            'Choose a connected regional plot without a refinery.',
          )
          pay(actor, { to: bank, amount: refineryPrice, category: 'refinery', plot: move.plot })
          ;(game.plants ??= []).push(move.plot)
          wait(
            'refinery',
            p.name + ' built a refinery on plot ' + move.plot + ' for ' + money(refineryPrice) + '.',
            { plot: move.plot },
          )
          break
        }
        case 'pipe':
          check(
            business.includes(phase) && p.plots.includes(move.from) && canPipe(game, move.from, move.to),
            'Choose a supported shared border with a different owner.',
          )
          pay(actor, {
            to: bank,
            category: 'pipeline',
            amount: pipePrice,
            plot: move.to,
            fromPlot: move.from,
          })
          game.pipes.push({ from: move.from, to: move.to, id: 'p' + (game.revision + 1) })
          wait(
            'pipe',
            p.name +
              ' built a pipeline from ' +
              move.from +
              ' to ' +
              move.to +
              ' for ' +
              money(pipePrice) +
              '.',
            { plot: move.from },
          )
          break
        case 'offer': {
          check(business.includes(phase) || phase === 'debt', 'Trading is temporarily closed.')
          const { buyer, seller, price, plot } = move
          const offer: Offer = { buyer, seller, price, plot, by: actor }
          if (move.portfolio) offer.plots = [...(seats.find((s) => s.id === seller)?.plots ?? [])]
          const result = tradeCheck(game, offer)
          if (actor === buyer) check(result.buyer.cash >= price, 'Insufficient cash.')
          game.offer = offer
          break
        }
        case 'fire': {
          check(phase === 'fire', 'No fire to resolve.')
          const n = fireLoss(production(game, p))
          check(
            move.sites.length === n && new Set(move.sites).size === n,
            'Select the required number of different wells.',
          )
          for (const id of move.sites) {
            const strike = game.strikes.find((s) => s.siteId === id)
            check(
              strike && p.plots.includes(plotOfSite(id)) && !strike.capped && strike.outcome !== 'dry',
              'Choose your own producing well.',
            )
            strike.capped = true
          }
          wait('fire', p.name + ' capped ' + n + (n === 1 ? ' well.' : ' wells.'), { sites: move.sites })
          break
        }
        case 'removePipes': {
          check(phase === 'removePipes', 'No lines to remove.')
          const remove = game.pipes.filter((r) => p.plots.includes(r.from) && move.ids.includes(r.id))
          check(
            remove.length === move.ids.length &&
              p.plots.every((id) => remove.filter((r) => r.from === id).length === supported(game, id)),
            'Remove only excess lines on each affected plot.',
          )
          game.pipes = game.pipes.filter((r) => !remove.includes(r))
          wait('fire', p.name + ' removed unsupported pipelines.')
          break
        }
        case 'pay': {
          const due = game.debt
          check(phase === 'debt' && due, 'Nothing to settle.')
          pay(actor, due)
          game.debt = null
          if (due.category === 'interest')
            wait('payment', p.name + ' settled ' + money(due.amount) + ' in bank interest.')
          else if (due.category === 'payment') {
            // A pre-upgrade save may only have the outstanding bill and queue.
            game.pipelineBills ??= [due, ...game.queue]
            settle(p)
          } else if (due.category === 'drill') {
            game.remaining = Math.min(game.remaining, openSites(game, actor).length)
            if (game.remaining) game.phase = 'drill'
            else afterDrills()
            say(p.name + ' settled the drilling bill.')
          } else if (due.category === 'event') afterCard(p)
          else if (due.category === 'fee') finePaid(p)
          else afterDrills()
          break
        }
        case 'bankrupt': {
          check(phase === 'debt' && game.debt && p.cash < game.debt.amount, 'You can pay the bill.')
          bankrupt(p)
          break
        }
        default:
          check(false, 'That action is unavailable.')
      }
    }
  }
  if (input.offer) recordNegotiation(game, input.offer, actor, move)
  else if (game.offer && me?.bot) startNegotiation(game, me.id, game.offer, ctx)
  if (game.contracts?.length)
    game.contracts = game.contracts.filter(
      (c) => game.pipes.filter((p) => p.from === c.from && p.to === c.to).length === c.count,
    )
  if (!game.planUntil) checkTarget(game)
  handoff(game, move.type === 'start')
  updateClocks(game, input, actor, move, ctx.at)
  game.revision++
  if (ctx.headless && !game.report) {
    game.events = game.events.slice(-12)
    return { game, entries }
  }
  if (
    game.phase !== 'lobby' &&
    (move.type === 'start' ||
      game.turn !== input.turn ||
      !!entries.length ||
      game.events.length !== input.events.length)
  ) {
    const event = game.events.slice(input.events.length).join(' ') || move.type
    const point = frame(game, event, game.strikes.slice(input.strikes.length))
    const change = boardChange(input, game)
    if (change) point.board = change
    game.history.push(point)
  }
  if (game.report) game.report.history = game.history
  recordActivity(input, game, actor, move, entries, ctx.at)
  game.events = game.events.slice(-12)
  return { game, entries }
}
