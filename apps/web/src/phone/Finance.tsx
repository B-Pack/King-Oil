import { useState } from 'react'
import { bankTerms, bidStep, boardFor, owner, recoveryRollNeeded } from '@king/config'
import { type Controls, player, money } from './shared'

export function Finance({ room, me, act, disabled }: Controls) {
  const [value, setValue] = useState('5000')
  const [to, setTo] = useState('')
  if (!room.config?.finance || room.phase === 'finished' || !room.turn) return null
  const active = room.active === me.id
  const waiting = me.eliminated
  const canBorrow = active || waiting
  const cash = me.cash ?? 0
  const debt = active && room.debt
  const locked =
    disabled ||
    !!(room.hold || room.offer || room.auction || room.planUntil) ||
    !['draw', 'declare', 'drill', 'purchase', 'end', 'debt', 'fine'].includes(room.phase)
  const amount = Number(value)
  const valid = Number.isSafeInteger(amount) && amount > 0 && amount % bidStep === 0
  const targets = room.seats.filter(
    (s) => s.id !== me.id && (active || s.eliminated || (room.phase === 'debt' && s.id === room.active)),
  )
  const target = targets.find((s) => s.id === to) ?? targets[0]
  const loans = room.loans ?? []
  const principal = loans.find((l) => l.lender === 'bank')?.principal ?? 0
  const terms = bankTerms(principal + (valid ? amount : 0))
  const name = (id: string) => player(room, id)?.name ?? 'Bank'
  const roll = room.recoveryRolls?.[me.id]
  const rolled = roll && roll.round === room.round
  const offers = room.loanOffers ?? []
  const land = waiting
    ? boardFor(room).plots.filter((p) => !owner(room, p.id) && !room.closed.includes(p.id))
    : []
  return (
    <article className="ph-plan ko-finance" data-testid="finance">
      <h2>{waiting ? 'Recovery desk' : 'Loans & transfers'}</h2>
      {locked && <p>Finance opens after the current decision or auction.</p>}
      {waiting && (
        <>
          <p>
            Watching with {money(cash)}. Buy vacant land, receive funds or roll {recoveryRollNeeded}+ on a d20
            for bank credit. One roll per round.
          </p>
          {roll && (
            <p role="status">
              Round {roll.round} · Rolled {roll.roll} / 20 ·{' '}
              {roll.roll >= recoveryRollNeeded ? 'Approved' : 'Declined'}
            </p>
          )}
          <details>
            <summary>Buy back in · {land.length} vacant</summary>
            {land.map((p) => (
              <button
                key={p.id}
                className="ph-secondary"
                disabled={locked || cash < p.price}
                onClick={() => act({ type: 'buyBack', plot: p.id })}
              >
                Plot {p.id} · {money(p.price)}
              </button>
            ))}
          </details>
        </>
      )}
      {offers.map(({ lender, borrower, principal }) => (
        <div className="ph-callout" key={lender + borrower}>
          {borrower === me.id ? (
            <>
              <b>
                {name(lender)} offers {money(principal)} interest-free
              </b>
              <button
                className="ph-secondary"
                disabled={locked || !canBorrow}
                onClick={() => act({ type: 'loanReply', lender, accept: true })}
              >
                Accept loan
              </button>
              <button
                className="ph-secondary"
                disabled={locked}
                onClick={() => act({ type: 'loanReply', lender, accept: false })}
              >
                Decline
              </button>
            </>
          ) : (
            <button
              className="ph-secondary"
              disabled={locked}
              onClick={() => act({ type: 'withdrawLoan', borrower })}
            >
              Withdraw offer to {name(borrower)} · {money(principal)}
            </button>
          )}
        </div>
      ))}
      {!canBorrow && !targets.length && (
        <p>Borrow and repay on your turn. You can help another company in debt or recovery.</p>
      )}
      {(canBorrow || !!targets.length) && (
        <label>
          Amount in dollars · {money(bidStep)} steps
          <input
            type="number"
            inputMode="numeric"
            min={bidStep}
            step={bidStep}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      )}
      {loans.map((loan) => (
        <div key={loan.lender + loan.borrower}>
          {loan.borrower === me.id ? (
            <>
              <p>
                Owed to {name(loan.lender)} · {money(loan.principal)}
                {loan.lender === 'bank' &&
                  ' · Interest ' + money(bankTerms(loan.principal).due) + ' each turn'}
              </p>
              {active && (
                <button
                  className="ph-secondary"
                  disabled={locked || !!debt || !valid || amount > cash || amount > loan.principal}
                  onClick={() => act({ type: 'repay', lender: loan.lender, amount })}
                >
                  Repay {valid ? money(amount) : 'principal'}
                </button>
              )}
            </>
          ) : (
            <p>
              {name(loan.borrower)} owes you {money(loan.principal)}
            </p>
          )}
        </div>
      ))}
      {canBorrow && (
        <>
          {valid && (
            <p>
              After borrowing · {money(principal + amount)} principal
              <br />
              {terms.percent}% interest · {money(terms.due)} due each turn starting next turn
            </p>
          )}
          <button
            className="ph-secondary"
            data-testid="borrow"
            disabled={locked || !valid || amount > room.bank || (waiting && !!rolled)}
            onClick={() => act({ type: 'borrow', amount })}
          >
            {waiting ? 'Roll d20 for ' : 'Borrow '}
            {valid && money(amount)}
          </button>
          <small>Bank available · {money(room.bank)}</small>
        </>
      )}
      {!waiting && !debt && target && (
        <details>
          <summary>Give money or offer credit</summary>
          <label>
            Recipient
            <select value={target.id} onChange={(e) => setTo(e.target.value)}>
              {targets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.eliminated && ' · Watching'}
                </option>
              ))}
            </select>
          </label>
          <p>
            Gifts are final. A loan needs acceptance. Both sides lose the agreement if either goes bankrupt.
          </p>
          {[false, true].map((loan) => (
            <button
              key={String(loan)}
              className="ph-secondary"
              disabled={
                locked ||
                !valid ||
                amount > cash ||
                (loan && (!!target.bot || offers.some((l) => l.borrower === target.id)))
              }
              onClick={() => act({ type: 'transfer', recipient: target.id, loan, amount })}
            >
              {loan ? 'Offer interest-free loan' : 'Give money'} · {valid && money(amount)}
            </button>
          ))}
        </details>
      )}
    </article>
  )
}
