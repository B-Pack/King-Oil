import { PropertyPerformance } from './Performance'
import { LivePrices } from './OfferHistory'
import { Finance } from './Finance'
import { Lots, PipelineStatement } from '../Settlement'
import { RateReply } from './Infrastructure'
import { Survey } from './Survey'
import { useRef, useState } from 'react'
import { ArrowRightLeft, Gavel, LockKeyhole } from 'lucide-react'
import { bidStep, openSites, owner, boardFor, plotOfSite, supply, gamePlan } from '@king/config'
import { useBoardSelection } from '../BoardSelection'
import { FieldMap } from './Map'
import { LotAnalysis } from './LotAnalysis'
import { FlowSummary } from './Pipelines'
import {
  Computer,
  Countdown,
  Intro,
  type Panel,
  type Controls,
  type Table,
  computerLabel,
  counts,
  money,
  player,
  plotOf,
  tradingPhase,
} from './shared'

function Parcel({ room, plot }: { room: Panel['room']; plot: number }) {
  const { producing, capped, open, blocked } = counts(room, plot)
  return (
    <p>
      {producing} producing · {capped} capped · {open} open{blocked > 0 && ' · ' + blocked + ' suspended'}
      <br />
      Printed price {money(plotOf(plot, room).price)}
      {room.config?.expansion && ' · Region ' + (1 + Math.floor((plot - 1) / 18))}
    </p>
  )
}

function Holdings({ room, plots }: { room: Panel['room']; plots: number[] }) {
  const total = plots.reduce((sum, id) => sum + plotOf(id, room).price, 0)
  return (
    <div className="ph-stack">
      <b>
        All {plots.length} plots · {money(total)} printed land value
      </b>
      <span>
        {plots.reduce((sum, id) => sum + counts(room, id).producing, 0)} producing wells ·{' '}
        {room.pipes.filter((p) => plots.includes(p.from)).length} outgoing pipelines
      </span>
      <details>
        <summary>Review properties</summary>
        {plots.map((id) => (
          <div key={id}>
            <b>Plot {id}</b>
            <Parcel room={room} plot={id} />
          </div>
        ))}
      </details>
      <small className="ph-loss">
        One total price. The seller stays in play with no land and may owe a no-site fine.
      </small>
    </div>
  )
}
function Projection({
  room,
  me,
  plot,
  buyer,
  plots,
}: Panel & { plot: number; buyer: string; plots?: number[] }) {
  if (!room.pipes.length) return null
  return (
    <div className="ph-stack">
      <b>Your pipeline totals after the sale</b>
      <FlowSummary room={room} me={me} transfer={{ plot, buyer, plots }} />
    </div>
  )
}

function tableSupply(room: Panel['room']) {
  return room.config ? gamePlan(room.config, room.seats.length).supply : supply
}
function Price({
  price,
  setPrice,
  room,
}: {
  room: Panel['room']
  price: string
  setPrice: (price: string) => void
}) {
  return (
    <label className="ph-field">
      Price in dollars
      <input
        aria-label="Offer price in dollars"
        data-testid="trade-price"
        type="number"
        inputMode="numeric"
        min={bidStep}
        max={tableSupply(room)}
        step={bidStep}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
    </label>
  )
}

function priceProblem(value: string, cash: number | null, room: Panel['room']) {
  const supply = tableSupply(room)
  const price = Number(value)
  if (!Number.isSafeInteger(price) || price < bidStep || price > supply || price % bidStep)
    return 'Use ' + money(bidStep) + ' steps from ' + money(bidStep) + ' to ' + money(supply) + '.'
  if (cash !== null && price > cash) return 'This price exceeds your available cash.'
}

export function Trade({ room, me, act, disabled }: Controls) {
  const [buying, setBuying] = useState(!me.plots.length && room.phase !== 'debt')
  const [partner, setPartner] = useState('')
  const [chosen, setChosen] = useState<number>()
  const [value, setValue] = useState<string>()
  const partners = room.seats.filter((s) => s.id !== me.id && !s.eliminated && (!buying || s.plots.length))
  const other = partners.find((s) => s.id === partner) ?? partners[0]
  const seller = buying ? other : me
  const buyer = buying ? me : other
  const plot = seller?.plots.find((p) => p === chosen) ?? seller?.plots[0]
  const portfolio =
    room.config?.portfolios && chosen === 0 && seller?.plots.length > 1 ? seller.plots : undefined
  const price =
    value ??
    (portfolio
      ? String(portfolio.reduce((sum, id) => sum + plotOf(id, room).price, 0))
      : plot
        ? String(plotOf(plot, room).price)
        : '')
  const emergency = room.phase === 'debt'
  const remaining = openSites(room, me.id).filter((s) => !portfolio && s.plot !== plot).length
  const blocked = !buying && !emergency && remaining < room.remaining
  const problem = blocked
    ? 'Keep enough open sites to finish your committed drills.'
    : priceProblem(price, buying ? me.cash : null, room)
  const reset = () => {
    setChosen(undefined)
    setValue(undefined)
  }
  return (
    <article className="ph-trade">
      <h2>
        <ArrowRightLeft size={19} /> Private trade
      </h2>
      {!emergency && (
        <div className="ph-buttons">
          {['Sell', 'Buy'].map((action, i) => (
            <button
              key={action}
              className="ph-secondary"
              aria-pressed={buying === !!i}
              data-testid={'trade-' + action.toLowerCase()}
              onClick={() => {
                setBuying(!!i)
                reset()
              }}
            >
              {action}
            </button>
          ))}
        </div>
      )}
      {!other || !seller?.plots.length ? (
        <p>No property is available to {buying ? 'buy' : 'sell'}.</p>
      ) : (
        <>
          <div className="ph-fields">
            <label>
              {buying ? 'Seller' : 'Buyer'}
              <select
                value={other.id}
                data-testid="trade-partner"
                onChange={(e) => {
                  setPartner(e.target.value)
                  reset()
                }}
              >
                {partners.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.bot ? ' · ' + computerLabel(s.bot) : !s.connected && ' · offline'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Property
              <select
                value={portfolio ? 0 : plot}
                data-testid="trade-plot"
                onChange={(e) => {
                  setChosen(Number(e.target.value))
                  setValue(undefined)
                }}
              >
                {room.config?.portfolios && seller.plots.length > 1 && (
                  <option value={0}>All properties ({seller.plots.length})</option>
                )}
                {seller.plots.map((id) => (
                  <option key={id} value={id}>
                    Plot {id}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {portfolio ? <Holdings room={room} plots={portfolio} /> : <Parcel room={room} plot={plot} />}
          {emergency && remaining < room.remaining && (
            <small>
              This emergency sale leaves {remaining} of your {room.remaining} committed drills available.
            </small>
          )}
          <Projection {...{ room, me, plot }} buyer={buyer.id} plots={portfolio} />
          <Price room={room} price={price} setPrice={setValue} />
          <small className={problem ? 'ph-loss' : ''}>
            {problem ??
              'Use ' +
                money(bidStep) +
                ' steps. Only ' +
                other.name +
                ' can see your terms.' +
                (room.solo || room.passPlay ? '' : ' The host TV shows both names.')}
          </small>
          <button
            className="ph-secondary"
            data-testid="offer"
            disabled={disabled || !!problem}
            onClick={() =>
              act({
                type: 'offer',
                ...(portfolio && { portfolio: true as const }),
                seller: seller.id,
                buyer: buyer.id,
                plot,
                price: Number(price),
              })
            }
          >
            Offer to {buying ? 'buy' : 'sell'}{' '}
            {portfolio ? 'all ' + portfolio.length + ' plots' : 'plot ' + plot}
          </button>
        </>
      )}
    </article>
  )
}

export function Offer(props: Controls) {
  return props.room.offer?.routeTo ? (
    <RateReply {...props} />
  ) : (
    <PropertyOffer key={props.room.offer?.by} {...props} />
  )
}
function PropertyOffer({ room, me, act, disabled }: Controls) {
  const { seller, buyer, plot, price, by, plots, replyBy, final } = room.offer!
  const [value, setValue] = useState(String(price))
  const buying = buyer === me.id
  const mine = by === me.id
  const other = player(room, buying ? seller : buyer)!
  const canPay = !buying || (me.cash ?? 0) >= price
  const problem = priceProblem(value, buying ? me.cash : null, room)
  return (
    <section className="ph-section ph-details ph-offer">
      <Intro
        label={
          <>
            <LockKeyhole size={16} /> {final ? 'Final offer' : 'Private offer'}
          </>
        }
        title={(buying ? 'Buy' : 'Sell') + (plots ? ' all ' + plots.length + ' plots' : ' plot ' + plot)}
      >
        <p>
          {buying ? 'From ' : 'To '}
          {other.name} · {money(price)}
        </p>
        {other.bot && <Computer bot={other.bot} />}
      </Intro>
      {replyBy && (
        <div className="ph-callout ph-offer-impact" data-testid="offer-impact">
          <b>
            {other.name}{' '}
            {room.phase === 'debt' ? 'is raising cash to pay a bill.' : 'is looking for drilling land.'}
          </b>
          <p>
            Your cash · {money(me.cash)} → {money((me.cash ?? 0) + (buying ? -price : price))}
          </p>
          <LivePrices room={room} />
          <small>Only an accepted offer changes ownership. The timer covers all counters.</small>
        </div>
      )}
      {plots ? <Holdings room={room} plots={plots} /> : <Parcel room={room} plot={plot} />}
      <Projection {...{ room, me, plot, buyer, plots }} />
      {mine ? (
        <p>
          Waiting for {other.name} to respond{other.bot || other.connected ? '.' : ' · Offline'}
        </p>
      ) : (
        <>
          <div className="ph-stack">
            <div className="ph-confirm">
              <button
                className="ph-secondary"
                data-testid="cancel-offer"
                disabled={disabled}
                onClick={() => act({ type: 'cancelOffer' })}
              >
                Decline
              </button>
              <button
                className="ph-action"
                data-testid="accept"
                disabled={disabled || !canPay}
                onClick={() => act({ type: plots ? 'acceptPortfolio' : 'accept' })}
              >
                Accept for {money(price)}
              </button>
            </div>
            {!canPay && (
              <small className="ph-loss">
                You can’t afford this offer.{!final && ' Try a lower counteroffer.'}
              </small>
            )}
          </div>
          {!final && (
            <div className="ph-stack">
              <Price room={room} price={value} setPrice={setValue} />
              <small className={problem ? 'ph-loss' : ''}>
                {problem ?? 'Change the price in ' + money(bidStep) + ' steps to counter.'}
              </small>
              <button
                className="ph-secondary"
                data-testid="counter"
                disabled={disabled || !!problem || Number(value) === price}
                onClick={() =>
                  act({ type: 'counter', ...(plots && { portfolio: true as const }), price: Number(value) })
                }
              >
                Send counteroffer
              </button>
            </div>
          )}
        </>
      )}
      {mine && (
        <button
          className="ph-link"
          data-testid="cancel-offer"
          disabled={disabled}
          onClick={() => act({ type: 'cancelOffer' })}
        >
          Withdraw offer
        </button>
      )}
    </section>
  )
}

export function Debt(props: Controls) {
  const { room, me, act, disabled } = props
  const debt = room.debt!
  const [confirm, setConfirm] = useState(false)
  const shortage = debt.amount - (me.cash ?? 0)
  const payee = player(room, debt.to)?.name ?? 'the bank'
  return (
    <section className="ph-section ph-details">
      <Intro
        label={
          debt.category === 'interest'
            ? 'Loan interest'
            : debt.category === 'payment'
              ? 'Pipeline payment'
              : debt.category === 'drill'
                ? 'Drilling bill'
                : debt.category === 'inactivity'
                  ? 'Inactivity fine'
                  : debt.category === 'event'
                    ? 'Equipment or pipeline bill'
                    : 'No open sites'
        }
        title={'Due ' + money(debt.amount)}
      >
        <p>
          Pay {payee}
          {debt.plot && ' · Plot ' + debt.plot}
        </p>
        {debt.rate !== undefined && (
          <small>
            {money(debt.rate)} × {debt.wells} {debt.wells === 1 ? 'well' : 'wells'}
          </small>
        )}
      </Intro>
      {debt.category === 'payment' && <PipelineStatement room={room} />}
      {shortage <= 0 ? (
        <button
          className="ph-action"
          data-testid="pay"
          disabled={disabled}
          onClick={() => act({ type: 'pay' })}
        >
          Pay {money(debt.amount)}
        </button>
      ) : (
        <>
          <div className="ph-callout ko-insolvency" role="alert">
            <b>Bankruptcy risk · {money(debt.amount)} due</b>
            <br />
            You’re short {money(shortage)}.{' '}
            {me.plots.length
              ? 'Try selling a property before declaring bankruptcy.'
              : 'You have no properties left to sell.'}
          </div>
          <Finance {...props} />
          {!!me.plots.length && <Trade {...props} />}
          {confirm ? (
            <div className="ph-stack">
              <p>
                {room.config?.finance
                  ? 'You’ll enter recovery if play continues. Your loans close. Open Bank after the auction to rejoin.'
                  : 'You’ll be eliminated and return ' + money(me.cash) + ' to the bank.'}
                {me.plots.length > 0 &&
                  ' If play continues, these plots go to auction in order: ' + me.plots.join(', ') + '.'}
              </p>
              <button
                className="ph-action"
                data-testid="confirm-bankrupt"
                disabled={disabled}
                onClick={() => act({ type: 'bankrupt' })}
              >
                Confirm bankruptcy
              </button>
              <button className="ph-link" onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button
              className="ph-link"
              data-testid="bankrupt"
              disabled={disabled}
              onClick={() => setConfirm(true)}
            >
              Declare bankruptcy
            </button>
          )}
        </>
      )}
    </section>
  )
}

export function Auction({ room, me, act, disabled, now }: Table) {
  const auction = room.auction!
  const [ceiling, setCeiling] = useState('')
  const { lots, index, bid, leader, passed } = auction
  const plot = lots[index]
  const high = player(room, leader)
  const bidder = player(room, auction.bidder ?? null)
  const mine = !bidder || bidder.id === me.id
  const next = bid + bidStep
  const leading = leader === me.id
  const out = me.eliminated || passed.includes(me.id)
  const short = (me.cash ?? 0) < next
  const status = me.eliminated
    ? 'Watching the auction'
    : out
      ? 'You’ve passed this lot.'
      : leading
        ? 'You’re the highest bidder.'
        : short
          ? 'Insufficient cash for the next bid.'
          : !mine
            ? 'Wait for your turn to bid.'
            : 'Passing takes you out of this lot.'
  return (
    <section className="ph-section ph-auction">
      <Intro
        label={
          <>
            <Gavel size={18} />
            Lot {index + 1} of {lots.length}
          </>
        }
        title={
          <>
            Plot {plot} · <Countdown auction={auction} now={now} />
          </>
        }
      >
        <Parcel room={room} plot={plot} />
      </Intro>
      <div className="ph-callout" aria-live="polite">
        <b data-testid="auction-bidder">
          {mine && !out && !leading
            ? 'Your turn to bid'
            : bidder
              ? bidder.name + ' is bidding'
              : 'Auction in progress'}
        </b>
        {bidder?.bot && <Computer bot={bidder.bot} />}
        <p>
          {high ? high.name + ' leads at ' + money(bid) : 'No bids yet'} · Next {money(next)}
        </p>
        <p>Available {money(me.cash)}</p>
        {!out && !short && !leading && (
          <small>
            If you win at {money(next)}, you keep {money((me.cash ?? 0) - next)} before bills.
          </small>
        )}
      </div>
      <Lots room={room} />
      {room.maxBid !== undefined && <small>Private bid limit · {money(room.maxBid)}</small>}
      {room.config?.autoBid && bidder && !out && !short && (
        <details className="ph-maximum">
          <summary>Automatic maximum bid</summary>
          <p>
            {mine ? 'Bid ' + money(next) + ' now' : 'Wait for your next bidding turn'} and authorize{' '}
            {money(bidStep)} raises up to your private limit on this lot. You pass automatically if the next
            bid exceeds this limit.
          </p>
          <label>
            Maximum in dollars
            <input
              type="number"
              inputMode="numeric"
              min={next}
              max={me.cash ?? 0}
              step={bidStep}
              value={ceiling}
              onChange={(e) => setCeiling(e.target.value)}
            />
          </label>
          <button
            data-testid="max-bid"
            className="ph-secondary"
            disabled={
              disabled ||
              !Number.isSafeInteger(Number(ceiling)) ||
              Number(ceiling) < next ||
              Number(ceiling) > (me.cash ?? 0) ||
              !!(Number(ceiling) % bidStep)
            }
            onClick={() => act({ type: 'maxBid', amount: Number(ceiling) })}
          >
            Bid up to {money(Number(ceiling))}
          </button>
        </details>
      )}
      {!me.eliminated &&
        (room.pipes.length ? (
          <div className="ph-stack" data-testid="auction-pipelines">
            <b>Pipeline totals · now vs. winning plot {plot}</b>
            <FlowSummary room={room} me={me} transfer={{ plot, buyer: me.id }} />
          </div>
        ) : (
          <small>No pipeline commitments on this lot</small>
        ))}
      <LotAnalysis
        key={plot}
        room={room}
        me={me}
        plot={plot}
        price={leading ? bid : next}
        eligible={!out && (!short || leading)}
      />
      <FieldMap room={room} target={{ plot }} />
      <div className="ph-sticky">
        <small>{status}</small>
        {!me.eliminated && (
          <div className="ph-confirm">
            <button
              className="ph-secondary"
              data-testid="pass"
              disabled={disabled || !mine || out || leading}
              onClick={() => act({ type: 'pass' })}
            >
              Pass
            </button>
            <button
              className="ph-action"
              data-testid="bid"
              disabled={disabled || !mine || out || leading || short}
              onClick={() => act({ type: 'bid', amount: next })}
            >
              Bid {money(next)}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

export function Properties(props: Table) {
  const { room, me } = props
  const preview = useRef<HTMLDivElement>(null)
  const [selection, setSelection] = useState<number>()
  const holder = selection && owner(room, selection)
  const closed = selection && room.closed.includes(selection)
  const wells = room.strikes.filter((s) => plotOfSite(s.siteId) === selection)
  function inspect(plot: number) {
    setSelection(plot)
    preview.current?.scrollIntoView({ block: 'start' })
  }
  useBoardSelection(({ plot }) => {
    if (props.disabled) return false
    inspect(plot)
    return true
  })
  return (
    <section className="ph-section ph-details">
      <Intro label={me.plots.length + ' owned · ' + room.closed.length + ' closed'} title="Properties" />
      <div className="ph-stack" ref={preview}>
        {selection ? (
          <>
            <div className="ph-row">
              <b>
                Plot {selection} · {holder ? holder.name : closed ? 'Closed' : 'Vacant'}
              </b>
              <button className="ph-link" data-testid="all-plots" onClick={() => setSelection(undefined)}>
                All plots
              </button>
            </div>
            {closed ? (
              <p>This property has closed permanently.</p>
            ) : (
              <>
                <FieldMap room={room} focus={selection} target={null} />
                <Parcel room={room} plot={selection} />
                <PropertyPerformance key={selection} room={room} me={me} plot={selection} />
                {wells.map((s) => (
                  <div className="ph-row" key={s.siteId}>
                    <b>Site {s.siteId}</b>
                    <span>
                      {s.capped
                        ? 'Capped by fire'
                        : s.outcome === 'dry'
                          ? 'Dry · Capped'
                          : s.outcome + ' oil'}
                    </span>
                  </div>
                ))}
              </>
            )}
          </>
        ) : (
          <>
            <p>Tap a plot to inspect its wells and open sites.</p>
            <FieldMap room={room} target={null} inspect={inspect} />
          </>
        )}
      </div>
      <Survey {...props} />
      {tradingPhase(props) ? (
        <Trade {...props} />
      ) : (
        <p>Private trading opens on your turn after the opening purchases and any mandatory choices.</p>
      )}
      <article>
        <h2>Property register</h2>
        {boardFor(room).plots.map((p) => {
          const seller = room.seats.find((s) => s.plots.includes(p.id))
          const closed = room.closed.includes(p.id)
          return (
            <button
              className="ph-record"
              aria-pressed={selection === p.id}
              onClick={() => inspect(p.id)}
              key={p.id}
            >
              <span>
                Plot {p.id} · {seller?.name ?? (closed ? 'Closed' : 'Vacant')}
              </span>
              {!closed && <Parcel room={room} plot={p.id} />}
            </button>
          )
        })}
      </article>
    </section>
  )
}
