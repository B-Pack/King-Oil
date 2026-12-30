import { DiscoveryChoice, PurchaseSurvey, SurveyReport } from './Survey'
import { Settlement } from '../Settlement'
import { RegionNotice } from '../RegionNotice'
import { regionalDraw } from '@king/config'
import { technology } from './planning'
import { plungerHeight } from '../plunger'
import { useState, useEffect, useRef } from 'react'
import { Check, ChevronLeft, ChevronRight, Flame, X } from 'lucide-react'
import {
  capacity,
  drillPrice,
  landAvailable,
  fireLoss,
  noSiteFee,
  openSites,
  owner,
  plotOfSite,
  boardFor,
  wells,
} from '@king/config'
import type { Hold, Preview, Snapshot, Strike } from '@king/protocol'
import { useBoardSelection } from '../BoardSelection'
import type { ScreenProps } from '../contract'
import { DrawOrder, Wildcat } from '../DrawOrder'
import { Engraving } from '../Engraving'
import { FieldMap } from './Map'
import { TurnSummary } from './Activity'
import {
  type Controls,
  type Table,
  Computer,
  Intro,
  Result,
  counts,
  isProducing,
  money,
  player,
  plotOf,
  watchingEvent,
  watchingPhase,
  wellCount,
} from './shared'

const captions: Record<Hold['kind'], string> = {
  drawOrder: 'First purchase',
  land: 'Property acquired',
  card: 'Wildcat',
  drill: 'Drilling result',
  fire: 'Oilfield fire',
  payment: 'Pipeline payment',
  pipe: 'Pipeline installed',
  gift: 'Team transfer',
  agreement: 'Pipeline agreement',
  refinery: 'Refinery built',
  sale: 'Property sold',
  lot: 'Lot sold',
  retire: 'Property closed',
  fee: 'No-site fine',
}

export function Intermission({ room, me, act, disabled, awaitingDraw, animation }: Table) {
  const hold = room.hold!
  const mine = room.active === me.id
  const active = player(room, room.active)
  const last = room.strikes.at(-1)
  const order = hold.kind === 'drawOrder'
  const siteId = hold.kind === 'drill' ? last?.siteId : undefined
  const plot = siteId ? plotOfSite(siteId) : hold.plot
  const route =
    hold.kind === 'payment' && hold.fromPlot && hold.plot
      ? { from: hold.fromPlot, to: hold.plot }
      : hold.kind === 'pipe'
        ? room.pipes.at(-1)
        : undefined
  const discovery =
    mine && hold.kind === 'card' && room.card?.event === 'discovery'
      ? room.surveys?.find((s) => s.discoveryAt === hold.at)
      : undefined
  const choosing = mine && hold.freeSurvey
  const statement = hold.kind === 'payment' && room.pipelineBills?.length
  const regional = regionalDraw(room)
  const canContinue = !awaitingDraw && !animation
  return (
    <section className="ph-section ph-hold">
      {statement ? (
        <Intro
          label={'Turn ' + room.turn + ' · ' + (active?.company || active?.name)}
          title="Pipeline payments"
        >
          <p>{hold.message}</p>
        </Intro>
      ) : order ? (
        <DrawOrder room={room} />
      ) : (
        <>
          {hold.kind === 'card' && room.card ? (
            <Wildcat card={room.card} />
          ) : (
            <>
              <Intro
                label={room.turn ? 'Turn ' + room.turn : 'Opening round'}
                title={hold.kind === 'payment' && !hold.fromPlot ? 'Bank interest' : captions[hold.kind]}
              />
              {hold.kind === 'fee' ? (
                <p>
                  There are no open sites to drill.{' '}
                  {room.card?.purchase && landAvailable(room)
                    ? 'One property may still be purchased.'
                    : 'No property purchase this turn.'}
                </p>
              ) : (
                <FieldMap
                  room={room}
                  focus={siteId ? plot : undefined}
                  target={plot ? { plot, siteId } : null}
                  highlight={hold.sites}
                  route={route}
                />
              )}
            </>
          )}
          {choosing ? (
            <DiscoveryChoice {...{ room, me, act, disabled }} />
          ) : discovery ? (
            <SurveyReport reading={discovery} />
          ) : regional ? (
            <RegionNotice room={room} viewer={me} />
          ) : (
            <div role="status" className="ph-stack">
              {siteId && last && !animation && <Result room={room} strike={last} />}
              <b>
                {siteId && !room.debt
                  ? 'Site ' + siteId + ' · ' + (last?.outcome === 'dry' ? 'Capped' : 'Producing')
                  : !mine && active
                    ? watchingEvent(room, active)
                    : hold.message}
              </b>
              {room.remaining > 0 && <small>{remainingText(room)} committed</small>}
            </div>
          )}
        </>
      )}
      <Settlement room={room} />
      {canContinue &&
        (mine ? (
          <button
            data-testid="continue"
            className={choosing ? 'ph-link' : 'ph-action'}
            disabled={disabled}
            onClick={() => act({ type: 'continue' })}
          >
            {choosing ? 'Skip free survey' : hold.kind === 'fee' ? 'Acknowledge' : 'Continue'}{' '}
            <ChevronRight size={20} />
          </button>
        ) : active?.bot ? (
          <p>{room.paused ? 'Computer turn paused.' : 'The computer will continue automatically.'}</p>
        ) : (
          <p aria-live="polite">Waiting for {active?.name} to continue.</p>
        ))}
    </section>
  )
}

export function Fine({ room, me, disabled, act }: Controls) {
  return (
    <section className="ph-section ph-fine">
      <Intro label={'Turn ' + room.turn + ' · No open sites'} title="You can’t drill">
        <p>
          {me.plots.length ? 'Every site you own is producing or capped.' : 'You don’t own any properties.'}
        </p>
      </Intro>
      <div className="ph-callout" role="alert">
        <strong>You must drill at least one well, but you have no open sites.</strong>
        <p>Mandatory fine · {money(noSiteFee)}</p>
        <p>
          {room.card?.purchase && landAvailable(room)
            ? 'After paying, you may buy a property.'
            : 'No property purchase is available.'}
        </p>
      </div>
      {(me.cash ?? 0) < noSiteFee && (
        <p>
          {me.plots.length
            ? 'You can try selling a property to cover the shortfall.'
            : 'You don’t have enough cash or property to cover the fine.'}
        </p>
      )}
      <button
        className="ph-action"
        data-testid="pay-fine"
        disabled={disabled}
        onClick={() => act({ type: 'payFine' })}
      >
        Pay fine · {money(noSiteFee)}
      </button>
    </section>
  )
}

const remainingText = (room: Snapshot) => room.remaining + (room.remaining === 1 ? ' drill' : ' drills')
export function CardTurn({ room, me, act, disabled, navigate }: Controls) {
  const { card, phase } = room
  const mine = room.active === me.id
  const active = player(room, room.active)
  const open = openSites(room, me.id).length
  const producing = wellCount(room, me)
  const n = Math.min(open, card?.max ?? 0)
  const last = room.strikes.at(-1)
  const activeTurn = mine && !room.hold && !room.offer
  const ending = activeTurn && phase === 'end'
  const drawing = activeTurn && phase === 'draw'
  const declaring = activeTurn && phase === 'declare'
  if (ending)
    return (
      <section className="ph-section ph-details">
        <Intro label={'Turn ' + room.turn + ' · Summary'} title="Finish your turn">
          <p>You can still trade property or buy pipelines.</p>
        </Intro>
        <TurnSummary room={room} me={me} />
        <div className="ph-sticky">
          <End {...{ act, disabled }} />
        </div>
      </section>
    )
  const title = drawing
    ? 'Draw a Wildcat'
    : declaring
      ? 'Declare your drills'
      : mine
        ? 'Current Wildcat'
        : active
          ? active.bot
            ? watchingPhase[phase]
            : active.name + '’s turn'
          : 'Wildcat deck'
  return (
    <section className="ph-section">
      <Intro label={'Turn ' + room.turn + (mine ? ' · Your turn' : '')} title={title}>
        {drawing && (
          <p>
            {producing} producing {producing === 1 ? 'well' : 'wells'} · {open} open{' '}
            {open === 1 ? 'site' : 'sites'}
          </p>
        )}
      </Intro>
      {card && phase !== 'draw' ? (
        <Wildcat card={card} />
      ) : (
        <div className="ph-deck" aria-hidden="true">
          <div>KING OIL</div>
          <Engraving />
          <span>Wildcat</span>
        </div>
      )}
      {last && !declaring && <Result compact room={room} strike={last} />}
      {drawing ? (
        <>
          <p>
            Before drawing, you can trade land or lay pipelines.
            {room.config?.surveys && ' Open Properties for a geological survey.'}
          </p>
          <button
            className="ph-action"
            data-testid="draw"
            disabled={disabled}
            onClick={() => act({ type: 'draw' })}
          >
            Draw Wildcat
          </button>
        </>
      ) : declaring ? (
        <>
          <p>
            {open === 1
              ? 'You have one open site. Commit to drilling it this turn.'
              : 'Commit to a total. You can split the drills across your ' + open + ' open sites.'}
          </p>
          <div className="ph-buttons">
            {Array.from({ length: n }, (_, i) => i + 1).map((count) => (
              <button
                key={count}
                className="ph-action"
                aria-label={'Declare ' + count + (count === 1 ? ' drill' : ' drills')}
                data-testid={'declare-' + count}
                disabled={disabled}
                onClick={() => act({ type: 'declare', count })}
              >
                {count}
              </button>
            ))}
          </div>
        </>
      ) : activeTurn && phase === 'drill' ? (
        <button className="ph-secondary" onClick={() => navigate('Drilling')}>
          {remainingText(room)} remaining <ChevronRight />
        </button>
      ) : (
        <p>
          {!mine && active
            ? active.bot
              ? watchingEvent(room, active)
              : 'Waiting for ' + active.name + '.'
            : 'Follow the turn on the table.'}
        </p>
      )}
    </section>
  )
}

function End({ act, disabled, skip = false }: Pick<Controls, 'act' | 'disabled'> & { skip?: boolean }) {
  return (
    <button
      className={skip ? 'ph-link' : 'ph-action'}
      data-testid="end"
      disabled={disabled}
      onClick={() => act({ type: 'end' })}
    >
      {skip ? 'Skip & end turn' : 'End turn'}
    </button>
  )
}

export function Selector({
  room,
  me,
  act,
  preview,
  disabled,
  trade,
  in3D,
  plannedPlot,
}: Table & { trade?: () => void; plannedPlot?: number }) {
  const [selected, setSelected] = useState<Preview>(null)
  const [focus, setFocus] = useState(plannedPlot)
  const buying = room.phase !== 'drill'
  const optional = room.phase === 'purchase'
  const open = openSites(room, me.id)
  const available = me.plots.filter((id) => open.some((s) => s.plot === id))
  const previous = room.strikes.findLast((s) => s.seatId === me.id)
  const lastPlot = previous && plotOfSite(previous.siteId)
  const current =
    focus && available.includes(focus)
      ? focus
      : lastPlot && available.includes(lastPlot)
        ? lastPlot
        : available[0]
  const choices: NonNullable<Preview>[] = buying
    ? boardFor(room)
        .plots.filter((p) => !owner(room, p.id) && !room.closed.includes(p.id))
        .map((p) => ({ plot: p.id }))
    : open.filter((s) => s.plot === current).map((s) => ({ plot: s.plot, siteId: s.id }))
  const discount = technology(room, me)
  const price = buying && selected ? plotOf(selected.plot, room).price : 0
  const short = price > (me.cash ?? 0)
  const last = room.strikes.at(-1)
  const choose = (p: Preview) => {
    if (disabled) return
    setSelected(p)
    preview(p)
  }
  useBoardSelection(({ plot, siteId }) => {
    if (disabled) return false
    if (buying) {
      if (!choices.some((choice) => choice.plot === plot)) return false
      choose({ plot })
    } else {
      if (!open.some((site) => site.plot === plot && site.id === siteId)) return false
      setFocus(plot)
      choose({ plot, siteId })
    }
    return true
  })
  function cycle(step: number) {
    const index = choices.findIndex((p) => p.plot === selected?.plot && p.siteId === selected.siteId)
    const next =
      index < 0 ? (step > 0 ? 0 : choices.length - 1) : (index + step + choices.length) % choices.length
    if (choices[next]) choose(choices[next])
  }
  function confirm() {
    if (selected?.siteId) act({ type: 'drill', siteId: selected.siteId })
    else if (buying && selected) act({ type: 'buy', plot: selected.plot })
  }
  return (
    <section className="ph-section ph-select">
      <Intro
        label={
          buying
            ? optional
              ? 'Optional purchase'
              : 'Your turn · Buy land'
            : 'Your turn · ' + remainingText(room) + ' left'
        }
        title={buying ? 'Choose a property' : 'Drill plot ' + current}
      >
        {buying ? (
          <p>
            {!choices.length
              ? 'No vacant properties remain.'
              : optional && selected && room.config?.surveys
                ? 'Use the arrows to compare vacant plots.'
                : 'Tap a vacant plot to check its price.'}
          </p>
        ) : available.length > 1 ? (
          <label className="ph-field">
            Drill on
            <select
              aria-label="Drill on plot"
              data-testid="drill-plot"
              value={current}
              disabled={disabled}
              onChange={(e) => {
                choose(null)
                setFocus(Number(e.target.value))
              }}
            >
              {available.map((id) => (
                <option value={id} key={id}>
                  Plot {id} · {counts(room, id).open} open
                </option>
              ))}
            </select>
          </label>
        ) : last && (!room.solo || last.seatId === me.id) ? (
          <Result room={room} strike={last} compact />
        ) : (
          <p>Tap an open site to preview it on the table.</p>
        )}
      </Intro>
      <FieldMap
        room={room}
        focus={buying ? undefined : current}
        target={selected}
        choose={disabled ? undefined : choose}
      />
      {!!choices.length && (
        <div className="ph-picker">
          <div className="ph-selection">
            <button onClick={() => cycle(-1)} disabled={disabled} aria-label="Previous choice">
              <ChevronLeft />
            </button>
            <div aria-live="polite">
              <b>
                {!selected
                  ? buying
                    ? 'Select a plot'
                    : (in3D ? 'Plot ' + current : 'Select a site') + ' · ' + choices.length + ' open'
                  : buying
                    ? 'Plot ' + selected.plot
                    : 'Site ' + selected.siteId}
              </b>
              <small>
                {buying
                  ? selected
                    ? (counts(room, selected.plot).blocked
                        ? 'Drilling suspended'
                        : counts(room, selected.plot).open + ' sites') +
                      ' · ' +
                      money(price)
                    : optional
                      ? 'One property allowed'
                      : 'Highest unique price goes first'
                  : 'Cost ' +
                    money(Math.max(0, drillPrice.shallow - discount)) +
                    '–' +
                    money(Math.max(0, drillPrice.deep - discount))}
              </small>
            </div>
            <button onClick={() => cycle(1)} disabled={disabled} aria-label="Next choice">
              <ChevronRight />
            </button>
          </div>
          {optional && selected && room.config?.surveys && (
            <PurchaseSurvey room={room} me={me} act={act} disabled={disabled} plot={selected.plot} />
          )}
          {short && (
            <p className="ph-loss">You need {money(price - (me.cash ?? 0))} more to buy this plot.</p>
          )}
          {!buying && (me.cash ?? 0) < drillPrice.deep - discount && (
            <p className="ph-loss">A drill could cost more than your remaining cash.</p>
          )}
          <div className="ph-confirm">
            {selected && (
              <button
                aria-label="Cancel selection"
                data-testid="cancel"
                className="ph-cancel"
                onClick={() => choose(null)}
                disabled={disabled}
              >
                <X />
              </button>
            )}
            <button
              className="ph-action"
              data-testid={buying ? 'buy' : 'drill'}
              onClick={confirm}
              disabled={disabled || !selected || short}
            >
              {buying ? (price ? 'Buy for ' + money(price) : 'Buy property') : 'Confirm drill'}
            </button>
          </div>
        </div>
      )}
      {optional && <TurnSummary room={room} me={me} compact />}
      {optional && (
        <div className="ph-buttons">
          <button className="ph-link" data-testid="private-trade" onClick={trade}>
            Private trade
          </button>
          <End {...{ act, disabled }} skip />
        </div>
      )}
    </section>
  )
}

export function Fire({ room, me, act, disabled, preview }: Table) {
  const [selected, setSelected] = useState<string[]>([])
  const removing = room.phase === 'removePipes'
  const loss = fireLoss(wellCount(room, me))
  const groups = me.plots
    .map((plot) => {
      const pipes = room.pipes.filter((p) => p.from === plot)
      const items = removing
        ? pipes.map((p) => ({ id: p.id, label: 'To plot ' + p.to }))
        : room.strikes
            .filter((s) => isProducing(s) && plotOfSite(s.siteId) === plot)
            .map((s) => ({ id: s.siteId, label: 'Site ' + s.siteId }))
      return { plot, items, excess: Math.max(0, pipes.length - capacity(wells(room, plot))) }
    })
    .filter((g) => (removing ? g.excess : g.items.length))
  const total = removing ? groups.reduce((sum, g) => sum + g.excess, 0) : loss
  const toggle = (id: string) =>
    setSelected((ids) => (ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]))
  return (
    <section className="ph-section ph-details">
      <Intro
        label={
          <>
            <Flame size={18} />
            Oilfield fire
          </>
        }
        title={removing ? 'Remove unsupported lines' : 'Choose wells to cap'}
      >
        <p>
          {removing
            ? 'Meet the removal count on each plot.'
            : 'Selected wells will be capped permanently. No drilling or land purchase this turn.'}
        </p>
      </Intro>
      {groups.map((g) => {
        const picked = g.items.filter((item) => selected.includes(item.id)).length
        const full = removing ? picked >= g.excess : selected.length >= total
        return (
          <article key={g.plot}>
            <h2>
              Plot {g.plot} ·{' '}
              {removing ? picked + ' of ' + g.excess + ' selected' : g.items.length + ' producing'}
            </h2>
            <div className="ph-choices">
              {g.items.map(({ id, label }, i) => {
                const chosen = selected.includes(id)
                return (
                  <button
                    className="ph-secondary"
                    key={id}
                    aria-pressed={chosen}
                    data-testid={(removing ? 'remove-' : 'fire-site-') + id}
                    disabled={disabled || (!chosen && full)}
                    onClick={() => {
                      toggle(id)
                      preview(chosen ? null : removing ? { plot: g.plot } : { plot: g.plot, siteId: id })
                    }}
                  >
                    {chosen && <Check size={16} />}
                    {removing ? i + 1 + '. ' : ''}
                    {label}
                  </button>
                )
              })}
            </div>
          </article>
        )
      })}
      <div className="ph-sticky">
        <button
          className="ph-action"
          data-testid={removing ? 'remove-pipes' : 'fire'}
          disabled={disabled || selected.length !== total}
          onClick={() =>
            act(removing ? { type: 'removePipes', ids: selected } : { type: 'fire', sites: selected })
          }
        >
          {removing ? 'Remove lines' : 'Cap wells'} · {selected.length} / {total}
        </button>
      </div>
    </section>
  )
}

export function Reveal({ strike, room, duration, now, skip }: ScreenProps & { strike: Strike }) {
  const driller = player(room, strike.seatId)
  const revealAt = strike.at + duration * 0.66
  const [revealed, setRevealed] = useState(() => now() >= revealAt)
  const button = useRef<HTMLButtonElement>(null)
  const gauge = useRef<HTMLElement>(null)
  useEffect(() => {
    if (revealed || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame: number
    const update = () => {
      if (!gauge.current) return
      const height = plungerHeight((now() - strike.at) / duration, strike.outcome)
      gauge.current.style.transform = 'translateY(' + (3 - height) * 26 + 'px)'
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [strike.at, strike.outcome, duration, now, revealed])
  useEffect(() => {
    const timer = setTimeout(() => setRevealed(true), Math.max(0, revealAt - now()))
    return () => clearTimeout(timer)
  }, [revealAt, now])
  useEffect(() => {
    button.current?.focus()
  }, [])
  return (
    <div className="ph-reveal" role="dialog" aria-label="Drilling">
      <div>
        <Intro
          label={'Plot ' + plotOfSite(strike.siteId) + ' · Site ' + strike.siteId}
          title={driller?.name + ' is drilling'}
        >
          {driller?.bot && <Computer bot={driller.bot} />}
        </Intro>
        <div aria-live="polite">
          {revealed ? (
            <Result room={room} strike={strike} />
          ) : (
            <div className="ph-gauge" aria-label="Drilling depth">
              <i ref={gauge} />
            </div>
          )}
        </div>
        <button className="ph-secondary" ref={button} onClick={skip} data-testid="skip">
          Skip animation
        </button>
      </div>
    </div>
  )
}
