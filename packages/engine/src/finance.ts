import { bankruptcyMinimum, bidStep, boardFor, landAvailable, owner, recoveryRollNeeded } from '@king/config'
import type { Debt, FinanceAction, Loan } from '@king/protocol'
import { bank, check, money, type Game, type Player, type Context } from './state'

type Pay = (from: string, debt: Debt) => void

function validAmount(amount: number) {
  check(Number.isSafeInteger(amount) && amount > 0 && amount % bidStep === 0, 'Use positive $500 increments.')
}

// Preserve the cash floor, never manufacture money. When reserves run out,
// record the same unpaid entitlement as for an insolvent Wildcat award.
export function insolvency(game: Game, player: Player, pay: Pay) {
  const id = player.id
  game.loanOffers = game.loanOffers?.filter((l) => l.lender !== id && l.borrower !== id)
  game.loans = game.loans?.filter((l) => l.lender !== id && l.borrower !== id)
  const difference = bankruptcyMinimum - player.cash
  const amount = Math.min(game.bank, difference)
  if (amount < 0) pay(id, { to: bank, category: 'bankruptcy', amount: -amount, plot: null })
  if (amount > 0) pay(bank, { to: id, category: 'bailout', amount, plot: null })
  player.unpaid += difference - amount
}

export function finance(game: Game, actor: string, move: FinanceAction, ctx: Context, pay: Pay) {
  check(game.config?.finance && game.config.preset !== 'classic' && game.turn > 0, 'Finance is disabled.')
  const player = game.seats.find((s) => s.id === actor)
  check(
    player && !player.bot && !game.auction && !game.offer && !game.hold && !game.planUntil,
    'Finance unavailable.',
  )
  check(
    ['draw', 'declare', 'drill', 'purchase', 'end', 'debt', 'fine'].includes(game.phase),
    'Finish mandatory actions first.',
  )
  const active = actor === game.active
  const open = active || player.eliminated
  const say = (text: string) => game.events.push(text)
  const revive = (seat: Player) => {
    if (!seat.eliminated) return
    seat.eliminated = false
    say(seat.name + ' rejoined. Their next turn starts in the next round.')
  }
  const transfer = (lender: string, borrower: Player, principal: number, credit: boolean) => {
    pay(lender, { to: borrower.id, amount: principal, category: credit ? 'loan' : 'gift', plot: null })
    if (credit) {
      const loans = (game.loans ??= [])
      const prior = loans.find((l) => l.lender === lender && l.borrower === borrower.id)
      if (prior) prior.principal += principal
      else loans.push({ lender, borrower: borrower.id, principal })
    }
    revive(borrower)
    say(borrower.name + ' received ' + money(principal) + (credit ? ' on loan.' : ' as a gift.'))
  }
  const offers = game.loanOffers ?? []
  function offerFor(lender: string, borrower: string): Loan {
    const offer = offers.find((l) => l.lender === lender && l.borrower === borrower)
    check(offer, 'This offer is no longer available.')
    game.loanOffers = offers.filter((l) => l !== offer)
    return offer
  }
  switch (move.type) {
    case 'borrow': {
      check(open, 'Request a bank loan on your turn or while awaiting recovery.')
      validAmount(move.amount)
      check(move.amount <= game.bank, 'The bank cannot fund this loan.')
      if (player.eliminated) {
        const round = game.round ?? 1
        const rolls = (game.recoveryRolls ??= {})
        check(rolls[actor]?.round !== round, 'One recovery roll per round.')
        const roll = ctx.random(20) + 1
        rolls[actor] = { round, roll }
        say(
          player.name +
            ' rolled ' +
            roll +
            ' on the recovery d20. ' +
            (roll >= recoveryRollNeeded ? 'Loan approved.' : 'Loan declined. Try next round.'),
        )
        if (roll < recoveryRollNeeded) return
      }
      transfer(bank, player, move.amount, true)
      break
    }
    case 'transfer': {
      const recipient = game.seats.find((s) => s.id === move.recipient && s.id !== actor)
      check(
        recipient &&
          !player.eliminated &&
          (active || recipient.eliminated || (game.phase === 'debt' && recipient.id === game.active)),
        'Choose an eligible recipient.',
      )
      check(!active || !game.debt, 'Clear your obligations before sending funds.')
      validAmount(move.amount)
      check(move.amount <= player.cash, 'Insufficient cash.')
      if (move.loan) {
        check(!recipient.bot, 'Only a person can consent to borrowing.')
        check(
          !offers.some((l) => l.lender === actor && l.borrower === recipient.id),
          'Withdraw your previous offer first.',
        )
        game.loanOffers = [...offers, { lender: actor, borrower: recipient.id, principal: move.amount }]
      } else transfer(actor, recipient, move.amount, false)
      break
    }
    case 'loanReply': {
      const offer = offerFor(move.lender, actor)
      if (move.accept) {
        check(open, 'Accept credit on your turn or during recovery.')
        transfer(offer.lender, player, offer.principal, true)
      }
      break
    }
    case 'withdrawLoan':
      offerFor(actor, move.borrower)
      break
    case 'repay': {
      check(active && !game.debt, 'Repay on your turn after settling bills.')
      validAmount(move.amount)
      const loan = game.loans?.find((l) => l.borrower === actor && l.lender === move.lender)
      check(loan && move.amount <= loan.principal, 'Check the outstanding principal.')
      pay(actor, { to: move.lender, category: 'repayment', amount: move.amount, plot: null })
      loan.principal -= move.amount
      game.loans = game.loans?.filter((l) => l.principal > 0)
      say(player.name + ' repaid ' + money(move.amount) + '.')
      break
    }
    case 'buyBack': {
      const plot = boardFor(game).plots.find((p) => p.id === move.plot)
      check(
        player.eliminated && plot && !owner(game, plot.id) && !game.closed.includes(plot.id),
        'Choose a vacant recovery property.',
      )
      pay(actor, { to: bank, category: 'land', plot: plot.id, amount: plot.price })
      player.plots.push(plot.id)
      revive(player)
      say(player.name + ' bought back in on plot ' + plot.id + '.')
      if (game.phase === 'purchase' && !landAvailable(game)) game.phase = 'end'
      break
    }
  }
}
