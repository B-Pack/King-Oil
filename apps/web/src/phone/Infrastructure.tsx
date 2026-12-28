import { LivePrices } from './OfferHistory'
import { refineryForecast } from './forecast'
import { Refinery } from '../board/Refinery'
import { useState } from 'react'
import {
  contractDiscount,
  bidStep,
  refineryPrice,
  refineryIncome,
  refineryReach,
  refiningBonus,
  routes,
  owner,
} from '@king/config'
import { type Controls, money, tradingPhase } from './shared'

type Line = ReturnType<typeof routes>[number]

function Terms({ line, me, room, act, disabled, reply = false }: Controls & { line: Line; reply?: boolean }) {
  const offer = reply ? room.offer : null
  const paying = line.target === me.id
  const mine = offer?.by === me.id
  const [fee, setFee] = useState(String(offer?.price ?? Math.max(1, line.wells) * contractDiscount * 3))
  const price = Number(fee)
  const invalid =
    !Number.isSafeInteger(price) ||
    price < bidStep ||
    price % bidStep !== 0 ||
    price > 10000000 ||
    (paying && price > (me.cash ?? 0))
  const savings = line.wells * contractDiscount
  return (
    <div className="ph-stack">
      <b>
        Plot {line.from} → {line.to} · {paying ? 'Pay' : 'Receive'} upfront
      </b>
      <p>
        {owner(room, line.to)?.name} pays {owner(room, line.from)?.name} once. The royalty drops from{' '}
        {money(line.rate)} to {money(line.rate - contractDiscount)} per well. At {line.wells} producing wells
        each bill falls by {money(savings)}.
      </p>
      <small>Starts with the next bill. Ends if ownership or line count changes.</small>
      {offer && (
        <b>
          {mine ? 'Waiting for a response' : 'Proposed fee'} · {money(offer.price)}
        </b>
      )}
      {offer && !mine && (
        <button
          className="ph-action"
          data-testid="accept-rate"
          disabled={disabled || (paying && offer.price > (me.cash ?? 0))}
          onClick={() => act({ type: 'acceptRate' })}
        >
          Accept for {money(offer.price)}
        </button>
      )}
      {!mine && !offer?.final && (
        <>
          <label>
            Upfront fee in dollars
            <input
              type="number"
              min={bidStep}
              step={bidStep}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
          </label>
          <small>
            {invalid
              ? 'Use $500 increments within your budget.'
              : savings
                ? 'At current production the discount covers this fee in ' +
                  Math.ceil(price / savings) +
                  (Math.ceil(price / savings) === 1 ? ' bill.' : ' bills.')
                : 'No savings at current production.'}
          </small>
          <button
            className="ph-secondary"
            data-testid="send-rate"
            disabled={disabled || invalid || price === offer?.price}
            onClick={() =>
              act(
                offer
                  ? { type: 'counterRate', price }
                  : { type: 'proposeRate', from: line.from, to: line.to, price },
              )
            }
          >
            {offer ? 'Counter' : 'Propose'} for {money(price)}
          </button>
        </>
      )}
      {offer && (
        <button className="ph-secondary" disabled={disabled} onClick={() => act({ type: 'cancelOffer' })}>
          {mine ? 'Withdraw' : 'Decline'}
        </button>
      )}
    </div>
  )
}
export function RateReply(props: Controls) {
  const { room } = props
  const line = routes(room).find((r) => r.from === room.offer?.plot && r.to === room.offer?.routeTo)
  return (
    <section className="ph-section ph-details">
      <h2>{room.offer?.final ? 'Final pipeline offer' : 'Private pipeline agreement'}</h2>
      {room.offer?.replyBy && (
        <small>
          The computer wants a lower rate. The timer covers all counters. Expiry cancels the deal.
        </small>
      )}
      <LivePrices room={room} />
      {line && <Terms {...props} line={line} reply key={room.revision} />}
    </section>
  )
}
export function Infrastructure(props: Controls) {
  const { room, me, act, disabled } = props
  const [selected, set] = useState(0)
  const allowed = tradingPhase(props) && room.phase !== 'debt'
  const sites = room.config?.refineries
    ? me.plots.filter((id) => !room.plants?.includes(id) && refineryReach(room, id).length)
    : []
  const hub = sites.includes(selected) ? selected : sites[0]
  const { extra, bonus, draws, others } = refineryForecast(room, me.id, hub)
  return (
    <>
      {room.config?.agreements && (
        <article>
          <h2>Pipeline agreements</h2>
          {routes(room)
            .filter((r) => !r.idle && (r.source === me.id || r.target === me.id))
            .map((line) => (
              <details key={line.from + '-' + line.to}>
                <summary>
                  Plot {line.from} → {line.to} · {line.contracted ? 'Agreed' : 'Standard'} {money(line.rate)}
                  /well
                </summary>
                {line.contracted ? (
                  <p>Discount ends if either owner or line count changes.</p>
                ) : allowed ? (
                  <Terms {...props} line={line} />
                ) : (
                  <p>Negotiate during your turn.</p>
                )}
              </details>
            ))}
          <small>Either owner of an active route can propose a discount.</small>
        </article>
      )}
      {room.config?.refineries && (
        <article className="ph-stack">
          <h2 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg viewBox="-34 -34 68 68" width="46" height="46" aria-hidden="true" style={{ flex: 'none' }}>
              <Refinery />
            </svg>
            Regional refineries
          </h2>
          <b>Your bonus per royalty card · {money(refineryIncome(room, me.plots))}</b>
          <p>
            Each producing well on the hub or its direct same-region neighbours earns its owner{' '}
            {money(refiningBonus)} extra, once per royalty card. Idle connections count. Bonuses never stack.
          </p>
          {room.plants?.map((id) => (
            <small key={id}>
              Refinery {id} · {owner(room, id)?.name} · {refineryReach(room, id).join(', ') || 'Dormant'}
            </small>
          ))}
          {hub ? (
            <>
              <label>
                Refinery site
                <select value={hub} onChange={(e) => set(Number(e.target.value))}>
                  {sites.map((id) => (
                    <option key={id} value={id}>
                      Plot {id} · Region {Math.ceil(id / 18)}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                Newly served plots · {extra.join(', ') || 'None'}
                <br />
                Your extra income · {money(bonus)} per royalty card
              </p>
              <div className="ph-callout" data-testid="refinery-payback">
                <b>
                  {draws
                    ? 'Break even in ' + draws + (draws === 1 ? ' royalty draw' : ' royalty draws')
                    : 'No payback at current production'}
                </b>
                <p>
                  Counts only your newly covered producing wells at today’s output. Late in the game, consider
                  how many royalty cards you might still draw.
                </p>
                {others.map(({ seat, bonus }) => (
                  <p key={seat.id}>
                    {seat.company || seat.name} also earns {money(bonus)} on each of their royalty draws.
                  </p>
                ))}
              </div>
              <button
                className="ph-secondary"
                data-testid="refine"
                disabled={!allowed || disabled || (me.cash ?? 0) < refineryPrice}
                onClick={() => act({ type: 'refine', plot: hub })}
              >
                Build for {money(refineryPrice)}
              </button>
            </>
          ) : (
            <small>
              Requires an owned plot with a pipeline inside its region and no existing refinery on that plot.
            </small>
          )}
        </article>
      )}
    </>
  )
}
