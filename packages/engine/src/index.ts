import {
  auctionMs,
  bidStep,
  canPipe,
  capacity,
  extensionMs,
  fireLoss,
  noSiteFee,
  openSites,
  owner,
  pipePrice,
  plotOfSite,
  plots,
  routes,
  sites,
  startingCash,
  wells,
} from '@king/config'
import type { Debt, Hold, Offer, Preview } from '@king/protocol'
import {
  bank,
  changeOwner,
  check,
  finish,
  frame,
  host,
  money,
  post,
  shuffle,
  type Game,
  type Player,
  type Move,
  type Context,
  type Posting,
} from './state'
export { chooseBotAction } from './bot'
export { openRoom, upgrade, host, RuleError, type Context, type Game, type Move, type Posting } from './state'

function activePlayer(game: Game, actor: string) {
  const p = game.seats.find((s) => s.id === actor && !s.eliminated)
  check(p && game.active === actor, 'Wait for your turn.')
  return p
}
function vacant(game: Game, plot: number) {
  check(game.phase === 'land' || game.phase === 'purchase', 'Land sales are closed.')
  const property = plots.find((p) => p.id === plot)
  check(property, 'Unknown plot.')
  check(!game.closed.includes(plot) && !owner(game, plot), 'That plot is already owned or retired.')
  return property
}
function available(game: Game, p: Player, id: string) {
  check(game.phase === 'drill' && game.remaining > 0, 'Declare how many sites to drill first.')
  const site = sites.find((s) => s.id === id)
  check(site && p.plots.includes(site.plot), 'Choose a socket on your own plot.')
  check(!game.strikes.some((s) => s.siteId === id), 'That socket is already drilled.')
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
  if (game.phase === 'debt') check(seller.id === game.active, 'Raise cash by selling your property.')
  else if (seller.id === game.active)
    check(
      openSites(game, seller.id).filter((s) => s.plot !== o.plot).length >= game.remaining,
      'Finish your declared drills first.',
    )
  return { buyer, seller }
}
const business = ['draw', 'declare', 'drill', 'purchase', 'end']
const supported = (g: Game, plot: number) =>
  Math.max(0, g.pipes.filter((p) => p.from === plot).length - capacity(wells(g, plot)))
const production = (g: Game, p: Player) => p.plots.reduce((n, id) => n + wells(g, id), 0)

// A hold records the result of an already committed action. The next phase,
// player or invoice can only be selected by processing a separate Continue.
export function apply(input: Game, actor: string, move: Move, ctx: Context) {
  // Past report frames are immutable. Clone only mutable turn state and the
  // array being appended to, even in a long four-player game.
  const game: Game = structuredClone({ ...input, history: [] })
  game.history = input.history.slice()
  const { seats, phase, auction, hold } = game
  const entries: Posting[] = []
  const pay = (from: string, charge: Debt) => post(game, entries, from, charge)
  const say = (message: string) => game.events.push(message)
  const wait = (kind: Hold['kind'], message: string, extra: Partial<Hold> = {}) => {
    game.hold = { kind, message, at: ctx.at, ...extra }
    say(message)
  }
  const me = seats.find((p) => p.id === actor && !p.eliminated)
  const current = () => activePlayer(game, actor)
  function next(p: Player) {
    const i = seats.indexOf(p)
    return seats
      .slice(i + 1)
      .concat(seats.slice(0, i + 1))
      .find((s) => !s.eliminated)!
  }
  function afterDrills() {
    game.phase = game.card?.purchase ? 'purchase' : 'end'
  }
  function charge(p: Player, bill: Debt) {
    if (p.cash < bill.amount) {
      game.phase = 'debt'
      game.debt = bill
      say(p.name + ' must raise cash or declare bankruptcy.')
      return false
    }
    pay(p.id, bill)
    return true
  }
  function settle(p: Player) {
    game.phase = 'draw'
    const bill = game.queue.shift()
    if (bill && charge(p, bill)) {
      wait(
        'payment',
        p.name +
          ' paid ' +
          money(bill.amount) +
          ' for pipelines from ' +
          bill.fromPlot +
          ' to ' +
          bill.plot +
          '.',
        { plot: bill.plot!, fromPlot: bill.fromPlot },
      )
    }
  }
  function begin(p: Player) {
    game.turn++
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
    settle(p)
  }
  function noSites(p: Player) {
    if (charge(p, { amount: noSiteFee, category: 'fee', plot: null, to: bank })) {
      wait('fee', p.name + ' paid ' + money(noSiteFee) + ' for having no open sites.')
    }
  }
  function afterCard(p: Player) {
    if (!game.bank) return finish(game, 'bank')
    if (game.card?.kind === 'fire') {
      if (production(game, p)) game.phase = 'fire'
      else {
        game.phase = 'end'
        say('No producing wells were lost.')
      }
    } else if (!openSites(game, p.id).length) noSites(p)
    else game.phase = 'declare'
  }
  function startLot(lots: number[], index: number) {
    if (index === lots.length) {
      game.auction = null
      begin(seats.find((p) => p.id === game.nextTurn)!)
      return
    }
    game.phase = 'auction'
    game.active = null
    game.auction = {
      lots,
      index,
      bid: 0,
      leader: null,
      passed: [],
      deadline: ctx.at + auctionMs,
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
    game.active = winner?.id ?? game.nextTurn
    if (winner) wait('lot', winner.name + ' won plot ' + plot + ' for ' + money(auction.bid) + '.', { plot })
    else wait('retire', 'No bids. Plot ' + plot + ' has closed permanently.', { plot })
  }
  function afterPurchase(p: Player) {
    if (phase === 'purchase') {
      game.phase = 'end'
      return
    }
    if (seats.some((s) => !s.plots.length)) {
      game.active = next(p).id
      return
    }
    const byPrice = new Map<number, Player[]>()
    for (const s of seats) {
      const value = plots[s.plots[0] - 1].price
      byPrice.set(value, [...(byPrice.get(value) ?? []), s])
    }
    const ranked = [...byPrice.entries()].sort(([a], [b]) => b - a).map(([, group]) => group)
    const winner = ranked.find((group) => group.length === 1)?.[0] ?? ranked[0][ctx.random(ranked[0].length)]
    begin(winner)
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
        if (!game.debt && !game.remaining) afterDrills()
        break
      case 'payment':
        settle(p)
        break
      case 'fee':
        afterDrills()
        break
      case 'card':
        afterCard(p)
        break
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

  check(phase !== 'finished', 'The game is over.')
  const controlsTable = actor === host || (game.solo && seats.some((s) => s.id === actor && !s.bot))
  if (move.type === 'botSpeed') {
    check(controlsTable && seats.some((s) => s.bot), 'Only the host can set the computer pace.')
    check(move.speed === 'fast' || move.speed === 'normal', 'Invalid computer pace.')
    game.botSpeed = move.speed
  } else if (move.type === 'pause') {
    check(
      controlsTable && phase !== 'lobby' && game.paused !== move.paused,
      'Only the host can pause or resume a live game.',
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
    game.paused = move.paused
  } else {
    check(!game.paused, 'The host has paused play.')
    if (hold) {
      check(move.type === 'continue', 'The active player must press Continue.')
      advance(current(), hold)
    } else if (game.offer) {
      const offer = game.offer
      check(actor === offer.buyer || actor === offer.seller, 'A private negotiation is open.')
      if (move.type === 'cancelOffer') game.offer = null
      else {
        check(actor !== offer.by, 'Wait for the other party.')
        if (move.type === 'counter') {
          offer.price = move.price
          offer.by = actor
          const { buyer } = tradeCheck(game, offer)
          if (actor === buyer.id) check(buyer.cash >= offer.price, 'Insufficient cash.')
        } else {
          check(move.type === 'accept', 'Respond to the offer first.')
          const { buyer, seller } = tradeCheck(game, offer)
          pay(buyer.id, { to: seller.id, amount: offer.price, category: 'trade', plot: offer.plot })
          changeOwner(game, offer.plot, buyer)
          game.offer = null
          wait(
            'sale',
            buyer.name +
              ' bought plot ' +
              offer.plot +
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
      if (move.type === 'expire') {
        check(actor === 'system' && ctx.at >= auction.deadline, 'The deadline has not passed.')
        closeLot()
      } else {
        check(ctx.at < auction.deadline, 'Bidding has closed.')
        check(me && actor !== auction.leader && !auction.passed.includes(actor), 'You cannot bid or pass.')
        if (move.type === 'bid') {
          check(
            move.amount === auction.bid + bidStep && move.amount <= me.cash,
            'Bid exactly the next amount with available cash.',
          )
          auction.leader = actor
          auction.bid = move.amount
          if (auction.deadline - ctx.at <= extensionMs) auction.deadline += extensionMs
          say(me.name + ' bid ' + money(move.amount) + '.')
        } else {
          check(move.type === 'pass', 'The auction is in progress.')
          auction.passed.push(actor)
        }
        if (seats.every((s) => s.eliminated || s.id === auction.leader || auction.passed.includes(s.id)))
          closeLot()
      }
    } else if (phase === 'lobby') {
      switch (move.type) {
        case 'setBot': {
          const computer = seats.find((s) => s.id === move.seatId && s.bot)
          check(actor === host && computer, 'Only the host may adjust computer opponents.')
          check(['easy', 'medium', 'hard'].includes(move.difficulty), 'Invalid computer difficulty.')
          computer.bot = move.difficulty
          break
        }
        case 'addBot':
        case 'join': {
          check(seats.length < 4, 'This room is full.')
          let seat: Pick<Player, 'id' | 'name' | 'colour' | 'company' | 'bot'>
          if (move.type === 'join') {
            check(!game.solo || seats.length === 0, 'Solo games cannot be joined.')
            const { name, colour, company } = move
            seat = { id: actor, name, colour, company }
          } else {
            check(actor === host && ctx.newSeatId, 'Only the host may add computers.')
            check(seats.filter((s) => s.bot).length < 3, 'Leave a seat for a human player.')
            check(['easy', 'medium', 'hard'].includes(move.difficulty), 'Invalid computer difficulty.')
            // Keep the default red free for a joining player as long as possible.
            const colour = (['white', 'yellow', 'blue', 'red'] as const).find(
              (c) => !seats.some((s) => s.colour === c),
            )!
            const name = ['Tex', 'Pearl', 'Roy', 'Belle'].find(
              (n) => !seats.some((s) => s.name.toLowerCase() === n.toLowerCase()),
            )!
            seat = { id: ctx.newSeatId(), name, colour, bot: move.difficulty }
          }
          check(!seats.some((s) => s.id === seat.id), 'Already seated.')
          check(!seats.some((s) => s.colour === seat.colour), 'That colour is taken. Pick another.')
          check(!seats.some((s) => s.name.toLowerCase() === seat.name.toLowerCase()), 'That name is taken.')
          seats.push({ ...seat, ready: !!seat.bot, cash: 0, plots: [], eliminated: false, unpaid: 0 })
          pay(bank, { to: seat.id, amount: startingCash, category: 'allocation', plot: null })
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
          game.active = first.id
          game.phase = 'land'
          game.deck = shuffle(ctx.random)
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
            game.deck = shuffle(ctx.random)
            game.cursor = 0
          }
          const card = (game.card = game.deck[game.cursor++])
          const n = production(game, p)
          if (card.kind === 'fire') {
            const loss = fireLoss(n)
            wait(
              'card',
              loss
                ? 'Fire! Choose ' + loss + ' of your ' + n + ' producing wells to cap.'
                : 'Fire! No producing wells to lose.',
            )
          } else {
            const due = card.kind === 'depletion' ? card.rate : n * card.rate
            const amount = Math.min(game.bank, due)
            if (amount) pay(bank, { to: actor, amount, category: card.kind, plot: null })
            p.unpaid += due - amount
            wait(
              'card',
              p.name +
                ' collected ' +
                money(amount) +
                (card.kind === 'depletion'
                  ? ' for depletion.'
                  : ' on ' + n + ' producing ' + (n === 1 ? 'well.' : 'wells.')) +
                (due > amount ? ' Unpaid award ' + money(due - amount) + '.' : '') +
                (!game.bank ? ' The bank is empty.' : ''),
            )
          }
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
        case 'drill': {
          const site = available(game, p, move.siteId)
          const { cost, outcome } = ctx.drill(site)
          game.strikes.push({ siteId: site.id, seatId: actor, at: ctx.at, outcome, cost })
          game.remaining--
          const paid = charge(p, { to: bank, category: 'drill', plot: site.plot, amount: cost })
          wait(
            'drill',
            p.name +
              ' found ' +
              (outcome === 'dry' ? 'a dry hole' : outcome + ' oil') +
              ' at ' +
              site.id +
              ' · ' +
              money(cost) +
              (paid ? '' : ' due'),
            { plot: site.plot },
          )
          break
        }
        case 'end':
          check(phase === 'purchase' || phase === 'end', 'Finish the required steps first.')
          begin(next(p))
          break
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
          const offer = { buyer, seller, price, plot, by: actor }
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
          if (due.category === 'payment')
            wait('payment', p.name + ' settled ' + money(due.amount) + ' in pipeline charges.', {
              plot: due.plot!,
              fromPlot: due.fromPlot,
            })
          else if (due.category === 'drill') {
            game.remaining = Math.min(game.remaining, openSites(game, actor).length)
            if (game.remaining) game.phase = 'drill'
            else afterDrills()
            say(p.name + ' settled the drilling bill.')
          } else afterDrills()
          break
        }
        case 'bankrupt': {
          check(phase === 'debt' && game.debt && p.cash < game.debt.amount, 'You can pay the bill.')
          if (p.cash) pay(actor, { to: bank, amount: p.cash, category: 'bankruptcy', plot: null })
          p.eliminated = true
          game.debt = null
          game.queue = []
          game.remaining = 0
          game.card = null
          say(p.name + ' declared bankruptcy.')
          if (seats.filter((s) => !s.eliminated).length === 1) finish(game, 'solvent')
          else {
            game.nextTurn = next(p).id
            startLot([...p.plots], 0)
          }
          break
        }
        default:
          check(false, 'That action is unavailable.')
      }
    }
  }
  game.revision++
  if (
    game.phase !== 'lobby' &&
    (move.type === 'start' ||
      game.turn !== input.turn ||
      !!entries.length ||
      game.events.length !== input.events.length)
  ) {
    const event = game.events.slice(input.events.length).join(' ') || move.type
    game.history.push(frame(game, event, game.strikes.slice(input.strikes.length)))
  }
  if (game.report) game.report.history = game.history
  game.events = game.events.slice(-12)
  return { game, entries }
}
