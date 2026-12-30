import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'
import { SlidersHorizontal, X, Check, Download, Upload, Bookmark, Trash2 } from 'lucide-react'
import type { GameSetup, GameConfig, Snapshot, Preset, Victory } from '@king/protocol'
import {
  boardFor,
  fieldPlan,
  gamePlan,
  presetConfig,
  validateSetup,
  victoryLabel,
  cardRegistry,
  eventRegistry,
  offerPacing,
  offerLimits,
  teamSizes,
  rosterTeams,
  contractDiscount,
  refineryPrice,
  refiningBonus,
} from '@king/config'
import { AccountPresets } from './account/Presets'
import { accountToken, post } from './account'
import { warn } from './session'
import { useExpansion, usePresetLibrary } from './useExpansion'
import { effectLabel } from './PlayerKey'
import './options.css'

const names: Record<Preset, string> = {
  classic: 'Classic King Oil',
  expanded: 'Expanded King Oil',
  tycoon: 'Oil Tycoon · Experimental',
  sandbox: 'Custom Sandbox',
}
const titles: Record<Victory, string> = {
  classic: 'Original victory',
  solvent: 'Last solvent player',
  rounds: 'Highest worth after rounds',
  minutes: 'Highest worth after time limit',
  worth: 'First to net worth',
  production: 'First to producing wells',
}
const storageKey = 'king-oil:table-presets:v1'
const money = (n: number) => '$' + n.toLocaleString('en-US')
const cp = presetConfig('classic')
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 })
const setupChoice = create<{ setup?: GameSetup; owner?: string }>(() => ({}))
export function useTableSetup() {
  const supported = useExpansion()
  const { setup, owner } = setupChoice()
  return supported && (!owner || owner === accountToken()) ? setup : undefined
}

function sizes(n: number) {
  return Array.from({ length: n - 1 }, (_, i) => i + 2).map((v) => (
    <option value={v} key={v}>
      {v}
    </option>
  ))
}

function Toggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className="opt-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  )
}
function Numeric({
  label,
  n,
  set,
  min = 0,
  max = 10000000,
  step = 1,
  disabled = false,
}: {
  label: string
  n: number
  set: (n: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  return (
    <label className="opt-number">
      {label}
      <input
        type="number"
        inputMode={step === 1 ? 'numeric' : 'decimal'}
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(n) ? n : ''}
        onChange={(e) => set(e.target.valueAsNumber)}
        disabled={disabled}
      />
    </label>
  )
}
function Fold({
  name,
  note,
  children,
  initial = false,
}: {
  name: string
  note?: string
  children: ReactNode
  initial?: boolean
}) {
  return (
    <details className="opt-fold" open={initial}>
      <summary>
        {name} <small>{note}</small>
      </summary>
      <div>{children}</div>
    </details>
  )
}

type Plan = ReturnType<typeof gamePlan>
function figures(plan: Plan) {
  const n = plan.cards.length
  const count = plan.cards.filter((c) => c.purchase).length
  const p = count / (n || 1)
  const pct = (k: number) => number((k * 100) / (n || 1)) + '%'
  return { count, p, n, pct }
}

function CardStats({ plan }: { plan: Plan }) {
  const [rounds, setRounds] = useState(10)
  const { n, count, p, pct } = figures(plan)
  const drill = plan.cards.filter((c) => c.max > 0).length
  const income = plan.cards.filter((c) => c.kind === 'royalty' || c.kind === 'depletion').length
  const events = plan.cards.filter((c) => c.kind === 'event').length
  const fire = plan.cards.filter((c) => c.kind === 'fire').length
  return (
    <div className="opt-stats">
      <b>
        {n} cards · {count} with land for sale ({pct(count)})
      </b>
      <p>
        Drill {pct(drill)} · Income {pct(income)} · Fire {pct(fire)} · Expansion {pct(events)}
      </p>
      <p>Income includes base royalties and depletion. Categories can overlap.</p>
      <Numeric label="Rounds to estimate" n={rounds} min={1} max={1000} set={setRounds} />
      {Number.isInteger(rounds) && rounds >= 1 && rounds <= 1000 && (
        <p>
          {p > 0
            ? 'A purchase opportunity every ' + number(1 / p) + ' turns on average. '
            : 'No land cards. '}
          {number(p * rounds)} expected per player in {rounds} rounds with one draw each.
        </p>
      )}
    </div>
  )
}

function offerFrequency(c: GameConfig) {
  const { interval } = offerPacing(c)
  return interval === 1 ? 'once per round' : 'once every ' + interval + ' rounds'
}

function Summary({ config, players, plan }: { config: GameConfig; players: number; plan: Plan }) {
  const { n, count, pct } = figures(plan)
  const available = eventRegistry.filter((e) => plan.cards.some((c) => c.event === e.id))
  return (
    <div className="opt-summary" data-testid="table-summary">
      <b>
        {players} players · {plan.plotCount} properties · {boardFor(plan).sites.length} sites
      </b>
      <p>
        {number(plan.plotCount / players)} properties per player ·{' '}
        {config.properties ? 'Manual size' : config.density + ' density'}
      </p>
      <p>
        {money(plan.supply)} total · {money(config.startingCash)} each · {money(plan.reserve)} in bank
      </p>
      <p>
        {n} cards · {count} land ({pct(count)})
      </p>
      <p>
        {config.turnSeconds ? config.turnSeconds + 's turns' : 'Unlimited turns'} · {config.auctionSeconds}s
        bids{config.autoBid ? ' · Maximum bids allowed' : ''}
      </p>
      {config.computerOffers && (
        <p>
          Computer offers · {offerPacing(config).seconds}s to negotiate · At most {offerFrequency(config)} per
          player
        </p>
      )}
      {config.finance && <p>Loans, gifts and bankruptcy recovery enabled</p>}
      {config.agreements && <p>Negotiated pipeline rates enabled</p>}
      {config.refineries && <p>Regional refineries enabled</p>}
      {config.portfolios && <p>Whole portfolios · one negotiated price for all holdings</p>}
      {config.teamSize && (
        <p>
          Teams of {config.teamSize} · Transfers {config.teamGifts ? 'on' : 'off'}
        </p>
      )}
      {config.planSeconds && <p>Shared planning · {config.planSeconds}s per round on separate devices</p>}
      {config.planning && <p>Private planning enabled. Each action needs confirmation.</p>}
      {config.surveys && <p>Private surveys · {money(config.surveyPrice)} per property</p>}
      <p>{victoryLabel(config)}</p>
      {available.map((e) => (
        <p key={e.id}>
          <b>
            {e.name} × {config.events[e.id]?.quantity}
          </b>{' '}
          · {e.description} {!!config.events[e.id]?.value && effectLabel(config.events[e.id]!.value, e.unit)}
        </p>
      ))}
      {plan.warnings.map((w) => (
        <p className="opt-warning" key={w}>
          {w}
        </p>
      ))}
      {plan.errors.map((w) => (
        <p className="opt-warning" role="alert" key={w}>
          {w}
        </p>
      ))}
    </div>
  )
}

export function TableSummary({ room }: { room: Snapshot }) {
  const config = room.config ?? cp
  const players = Math.max(2, room.seats.length)
  const plan = gamePlan(config, players)
  return (
    <details className="table-summary">
      <summary>
        {names[config.preset]} · {plan.plotCount} plots · {boardFor(plan).sites.length} sites
      </summary>
      {room.seats.length < 2 && <small>Preview for the minimum two players</small>}
      <Summary {...{ config, players, plan }} />
      {rosterTeams(room.seats, config.teamSize).map((ids, i) => (
        <p key={i}>
          Team {i + 1} ·{' '}
          {room.seats
            .filter((s) => ids.includes(s.id))
            .map((s) => s.name)
            .join(' & ')}
        </p>
      ))}
      {!!room.inactivity && <p>Five-minute inactivity penalty enabled.</p>}
      <CardStats plan={plan} />
    </details>
  )
}

function readPresets(): { name: string; setup: GameSetup }[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as { name: string; setup: unknown }[]
    return saved.flatMap((s) => {
      try {
        return [{ name: String(s.name), setup: validateSetup(s.setup) }]
      } catch {
        // A single obsolete saved configuration should not hide other presets.
        return []
      }
    })
  } catch {
    return []
  }
}
function Presets({
  setup,
  load,
  invalid,
}: {
  setup: GameSetup
  load: (v: GameSetup) => void
  invalid: boolean
}) {
  const [presets, update] = useState(readPresets)
  const [name, setName] = useState('')
  const [message, tell] = useState('')
  const [json, paste] = useState('')
  const source = JSON.stringify(setup, null, 2)
  function store(next: typeof presets) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      update(next)
      tell('Saved on this device.')
    } catch {
      tell('Browser storage unavailable. Use JSON export instead.')
    }
  }
  function apply(raw: string) {
    try {
      if (raw.length > 65536) throw Error('Configuration exceeds 64 KB.')
      load(validateSetup(JSON.parse(raw)))
      tell('Loaded. Review the settings before applying.')
    } catch (e) {
      tell(
        e instanceof SyntaxError
          ? 'Cannot import. Check your JSON syntax.'
          : e instanceof Error
            ? 'Cannot import. ' + e.message
            : 'Check your JSON.',
      )
    }
  }
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([source], { type: 'application/json' }))
    link.download = 'king-oil-' + setup.config.preset + '-v1.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
  return (
    <>
      <p>
        These presets stay on this device. To copy one to your account, load it here and save it under My
        presets while signed in. JSON includes any seed you entered. Keep it private during play.
      </p>
      <label>
        Preset name
        <input value={name} maxLength={36} onChange={(e) => setName(e.target.value)} />
      </label>
      <button
        disabled={invalid || !name.trim()}
        onClick={() =>
          store([...presets.filter((p) => p.name !== name.trim()), { name: name.trim(), setup }])
        }
      >
        <Bookmark size={17} />
        {presets.some((p) => p.name === name.trim()) ? 'Replace preset' : 'Save preset'}
      </button>
      {presets.map((p) => (
        <div className="opt-buttons" key={p.name}>
          <button
            onClick={() => {
              load(p.setup)
              setName(p.name)
              tell('Loaded ' + p.name + '.')
            }}
          >
            {p.name}
          </button>
          <button aria-label={'Delete ' + p.name} onClick={() => store(presets.filter((s) => s !== p))}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button disabled={invalid} onClick={download}>
        <Download size={17} /> Export JSON
      </button>
      <label>
        Import a configuration file
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            if (file.size > 65536) return tell('Configuration exceeds 64 KB.')
            try {
              apply(await file.text())
            } catch {
              tell('Unable to read this file.')
            }
          }}
        />
      </label>
      <label>
        Or paste JSON
        <textarea maxLength={65536} value={json} onChange={(e) => paste(e.target.value)} />
      </label>
      <button disabled={!json.trim()} onClick={() => apply(json)}>
        <Upload size={17} />
        Import JSON
      </button>
      {message && <p role="status">{message}</p>}
    </>
  )
}

type Change = (v: Partial<GameConfig>) => void
// Group the controls without changing the registry or seeded deck order.
const eventGroups = [
  { target: 'global', title: 'All companies' },
  { target: 'region', title: 'One region' },
  { target: 'self', title: 'Individual company' },
].map(({ target, title }) => ({
  title,
  events: eventRegistry.filter((e) => e.target === target).sort((a, b) => a.name.localeCompare(b.name, 'en')),
}))

function Events({ c, set }: { c: GameConfig; set: Change }) {
  function feature(key: 'market' | 'surveys', enabled: boolean) {
    const events = { ...c.events }
    if (!enabled)
      for (const e of eventRegistry)
        if (e.dependency === key && events[e.id]) events[e.id] = { ...events[e.id]!, enabled: false }
    set({ [key]: enabled, events })
  }
  return (
    <>
      <h3>Teams &amp; planning</h3>
      <label>
        Companies per team
        <select
          value={c.teamSize ?? 0}
          onChange={(e) => set({ teamSize: Number(e.target.value) || undefined, teamGifts: false })}
        >
          <option value={0}>Individual play</option>
          {teamSizes(c.maxPlayers).map((n) => (
            <option value={n} key={n}>
              {n} per team
            </option>
          ))}
        </select>
      </label>
      <small>
        Use a capacity divisible into equal teams. Players join teams in rotation. The final roster must fill
        at least two teams.
      </small>
      {c.teamSize && (
        <Toggle
          label="Voluntary teammate transfers"
          checked={!!c.teamGifts}
          onChange={(teamGifts) => set({ teamGifts })}
        />
      )}
      <Toggle
        label="Simultaneous round planning"
        checked={!!c.planSeconds}
        onChange={(on) => set(on ? { planSeconds: 30, planning: true } : { planSeconds: undefined })}
      />
      {c.planSeconds && (
        <>
          <Numeric
            label="Planning seconds"
            n={c.planSeconds}
            min={10}
            max={90}
            set={(planSeconds) => set({ planSeconds })}
          />
          <p>
            Everyone plans privately before each round. Confirm actions in turn order. Shared-device games
            skip this window.
          </p>
        </>
      )}
      <h3>Trading &amp; infrastructure</h3>
      <Toggle
        label="Portfolio acquisitions"
        checked={!!c.portfolios}
        onChange={(portfolios) => set({ portfolios })}
      />
      {c.portfolios && (
        <p>
          Private trades can include every plot, well and outgoing pipeline. Selling all land leaves the
          company in play without drilling sites.
        </p>
      )}
      <Toggle
        label="Pipeline agreements"
        checked={!!c.agreements}
        onChange={(agreements) => set({ agreements })}
      />
      {c.agreements && (
        <p>
          Negotiate one fee to reduce future pipeline bills by {money(contractDiscount)} per well until
          ownership or line count changes.
        </p>
      )}
      <Toggle
        label="Regional refineries"
        checked={!!c.refineries}
        onChange={(refineries) => set({ refineries })}
      />
      {c.refineries && (
        <p>
          Spend {money(refineryPrice)} to add {money(refiningBonus)} per producing well on royalty cards for
          the hub and directly connected plots in its region, including competitors’ plots.
        </p>
      )}
      <h3>Market &amp; surveys</h3>
      <Toggle label="Dynamic market events" checked={c.market} onChange={(v) => feature('market', v)} />
      <Toggle label="Geological surveys" checked={c.surveys} onChange={(v) => feature('surveys', v)} />
      {c.surveys && (
        <Numeric
          n={c.surveyPrice}
          label="Survey price ($)"
          max={100000}
          set={(surveyPrice) => set({ surveyPrice })}
        />
      )}
      <h3>Wildcat events</h3>
      <Toggle label="Expansion cards" checked={c.expansion} onChange={(expansion) => set({ expansion })} />
      {c.expansion &&
        eventGroups.map(({ title, events }) => (
          <div className="opt-scope" key={title}>
            <h4>{title}</h4>
            {events.map((e) => {
              const option = c.events[e.id] ?? { enabled: false, quantity: e.quantity, value: e.value }
              const ready = !e.dependency || c[e.dependency]
              const update = (v: Partial<typeof option>) =>
                set({ events: { ...c.events, [e.id]: { ...option, ...v } } })
              return (
                <div className="opt-event" key={e.id}>
                  <Toggle
                    label={e.name}
                    checked={ready && option.enabled}
                    disabled={!ready}
                    onChange={(enabled) => update({ enabled })}
                  />
                  <p>
                    {e.description}{' '}
                    {!ready && (
                      <b>
                        Requires {e.dependency === 'market' ? 'dynamic market events' : 'geological surveys'}.
                      </b>
                    )}
                  </p>
                  {ready && option.enabled && (
                    <>
                      <Numeric
                        label={e.name + ' quantity'}
                        n={option.quantity}
                        min={1}
                        max={20}
                        set={(quantity) => update({ quantity })}
                      />
                      {!!e.value && (
                        <Numeric
                          label={e.name + ' effect (' + e.unit + ')'}
                          n={option.value}
                          min={1}
                          max={e.unit === '%' ? 90 : 100000}
                          set={(value) => update({ value })}
                        />
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        ))}
    </>
  )
}

function Deck({ c, set, plan }: { c: GameConfig; set: Change; plan?: Plan }) {
  const [custom, setCustom] = useState(![cp.purchasePercent, 30, 40, 50].includes(c.purchasePercent))
  return (
    <>
      <label>
        Deck
        <select value={c.deck} onChange={(e) => set({ deck: e.target.value as GameConfig['deck'] })}>
          <option value="original">Original inventory</option>
          <option value="scaled">Scale with players</option>
          <option value="custom">Custom quantities</option>
        </select>
      </label>
      <label>
        Land for sale
        <select
          value={custom ? 'custom' : c.purchasePercent}
          onChange={(e) => {
            setCustom(e.target.value === 'custom')
            if (e.target.value !== 'custom') set({ purchasePercent: Number(e.target.value) })
          }}
        >
          <option value={cp.purchasePercent}>Classic · {cp.purchasePercent}%</option>
          <option value={30}>Moderate · 30%</option>
          <option value={40}>Rapid · 40%</option>
          <option value={50}>Land rush · 50%</option>
          <option value="custom">Custom</option>
        </select>
      </label>
      {custom && (
        <Numeric
          label="Purchase target (%)"
          n={c.purchasePercent}
          set={(purchasePercent) => set({ purchasePercent })}
          step={0.001}
          max={100}
        />
      )}
      <label>
        Reshuffle
        <select
          value={c.reshuffle}
          onChange={(e) => set({ reshuffle: e.target.value as GameConfig['reshuffle'] })}
        >
          <option value="empty">When empty</option>
          <option value="each">After every draw</option>
        </select>
      </label>
      {c.deck === 'custom' && (
        <details className="opt-sub">
          <summary>Edit drilling, income and fire quantities</summary>
          <p>
            Royalty and depletion cards combine income and drilling. Land permissions are fitted to the chosen
            target where eligible.
          </p>
          {cardRegistry.map((e) => (
            <Numeric
              key={e.id}
              label={e.name}
              n={c.quantities[e.id] ?? 0}
              max={100}
              set={(quantity) => set({ quantities: { ...c.quantities, [e.id]: quantity } })}
            />
          ))}
        </details>
      )}
      {plan && <CardStats plan={plan} />}
    </>
  )
}

function Pacing({ c, set }: { c: GameConfig; set: Change }) {
  const pace = offerPacing(c)
  const times = [0, 30, 45, 60, 90]
  const [custom, setCustom] = useState(!times.includes(c.turnSeconds))
  const defaults = { classic: 1, solvent: 1, worth: 250000, production: 15, rounds: 12, minutes: 60 }
  return (
    <>
      <h3>Turn timing</h3>
      <label>
        Turn clock
        <select
          value={custom ? 'custom' : c.turnSeconds}
          onChange={(e) => {
            const different = e.target.value === 'custom'
            setCustom(different)
            set({ turnSeconds: different ? 120 : Number(e.target.value) })
          }}
        >
          {times.map((t) => (
            <option key={t} value={t}>
              {t ? t + ' seconds' : 'Unlimited'}
            </option>
          ))}
          <option value="custom">Custom</option>
        </select>
      </label>
      {custom && (
        <Numeric
          label="Turn seconds"
          n={c.turnSeconds}
          set={(turnSeconds) => set({ turnSeconds })}
          min={10}
          max={3600}
        />
      )}
      {!!c.turnSeconds && (
        <p>Time runs while help is open. Expiry forfeits the turn. Only mandatory obligations apply.</p>
      )}
      <Toggle
        label="Private off-turn planning"
        checked={c.planning}
        onChange={(planning) => set({ planning, ...(!planning && { planSeconds: undefined }) })}
      />
      <h3>Auctions</h3>
      <Numeric
        label="Seconds per bid"
        n={c.auctionSeconds}
        min={5}
        max={120}
        set={(auctionSeconds) => set({ auctionSeconds })}
      />
      <Toggle
        label="Allow automatic maximum bids"
        checked={c.autoBid}
        onChange={(autoBid) => set({ autoBid })}
      />
      <h3>Finance &amp; negotiation</h3>
      <Toggle
        label="Loans, gifts and bankruptcy recovery · Experimental"
        checked={!!c.finance}
        onChange={(finance) => set({ finance })}
      />
      {c.finance && (
        <p>
          Use Bank for credit and transfers. Interest is due before drawing. Bankrupt players can return while
          the game continues.
        </p>
      )}
      <Toggle
        label="Computer offers"
        checked={!!c.computerOffers}
        onChange={(computerOffers) =>
          set({
            computerOffers,
            ...(!computerOffers && { offerSeconds: undefined, offerInterval: undefined }),
          })
        }
      />
      {c.computerOffers && (
        <div className="opt-offers">
          <Numeric
            label="Seconds to negotiate"
            min={offerLimits.minSeconds}
            max={offerLimits.maxSeconds}
            n={pace.seconds}
            set={(offerSeconds) => set({ offerSeconds })}
          />
          <label>
            Limit per player
            <select value={pace.interval} onChange={(e) => set({ offerInterval: Number(e.target.value) })}>
              {Array.from({ length: offerLimits.maxInterval }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i ? 'Every ' + (i + 1) + ' rounds' : 'Once per round'}
                </option>
              ))}
            </select>
          </label>
          <p>
            All computers share this limit. The same opponent can approach you once every {pace.repeat}{' '}
            rounds. One timer covers the offer and all counters. Expiry costs nothing.
          </p>
        </div>
      )}
      <h3>Winning the game</h3>
      <label>
        Victory
        <select
          value={c.victory}
          onChange={(e) => {
            const victory = e.target.value as Victory
            set({ victory, target: defaults[victory] })
          }}
        >
          {(Object.keys(titles) as Victory[]).map((v) => (
            <option value={v} key={v}>
              {titles[v]}
            </option>
          ))}
        </select>
      </label>
      {c.victory !== 'classic' && c.victory !== 'solvent' && (
        <Numeric
          label={
            {
              worth: 'Target worth ($)',
              production: 'Producing wells',
              rounds: 'Rounds',
              minutes: 'Minutes',
            }[c.victory]
          }
          n={c.target}
          min={1}
          set={(target) => set({ target })}
        />
      )}
      <p>{victoryLabel(c)}. Bank insolvency and a sole surviving company can end play early.</p>
    </>
  )
}

function BoardPreview({ config, players }: { config: GameConfig; players: number }) {
  const map = boardFor(fieldPlan(config, players))
  const variant = map.highlands ? 'Odd-shaped' : map.expanded ? 'Rectangular' : 'Classic'
  return (
    <figure style={{ margin: '0.75rem auto', textAlign: 'center' }}>
      <svg
        viewBox={[500 - map.width / 2, 500 - map.height / 2, map.width, map.height].join(' ')}
        width="100%"
        height="156"
        role="img"
        aria-label={variant + ' map preview'}
      >
        <rect
          x={500 - map.width / 2}
          y={500 - map.height / 2}
          width={map.width}
          height={map.height}
          fill="#164832"
          rx="25"
        />
        {map.plots.map(({ id, polygon }) => (
          <polygon
            key={id}
            points={polygon.map((p) => p.join(',')).join(' ')}
            fill={['#d9c484', '#b9ca75', '#deac70'][id % 3]}
            stroke="#503d29"
            strokeWidth="7"
          />
        ))}
      </svg>
      <figcaption>
        {variant} · {players} players · {map.plots.length} plots
        {map.highlands && <small> · Sample layout. The lobby shows the actual terrain.</small>}
      </figcaption>
    </figure>
  )
}

function BoardEconomy({
  c,
  set,
  plan,
  players,
}: {
  c: GameConfig
  set: Change
  plan?: Plan
  players: number
}) {
  return (
    <>
      <Fold name="Board" note={c.properties !== null ? 'Manual' : c.density}>
        <label>
          Board size
          <select
            value={c.properties === null ? 'auto' : 'manual'}
            onChange={(e) =>
              set({
                properties: e.target.value === 'auto' ? null : Math.max(c.maxPlayers, plan?.plotCount ?? 18),
              })
            }
          >
            <option value="auto">Scale with players</option>
            <option value="manual">Manual</option>
          </select>
        </label>
        {c.properties !== null ? (
          <Numeric
            label="Properties"
            n={c.properties}
            min={Math.max(c.maxPlayers, 7)}
            max={81}
            set={(properties) => set({ properties })}
          />
        ) : (
          <label>
            Land density
            <select
              value={c.density}
              onChange={(e) => set({ density: e.target.value as GameConfig['density'] })}
            >
              <option value="crowded">Crowded · 75%</option>
              <option value="classic">Classic · 100%</option>
              <option value="spacious">Spacious · 125%</option>
              <option value="frontier">Frontier · 150%</option>
            </select>
          </label>
        )}
        <label>
          Map shape
          <select
            value={c.mapShape ?? 'auto'}
            onChange={(e) => set({ mapShape: e.target.value as GameConfig['mapShape'] })}
          >
            <option value="auto">Auto · odd-shaped at 12 players</option>
            <option value="rectangular">Rectangular</option>
            <option value="odd">Odd-shaped</option>
          </select>
        </label>
        <p>
          {c.mapShape === 'odd'
            ? 'Irregular parcels with no straight grid, at any table size.'
            : c.mapShape === 'rectangular'
              ? 'A plain grid with the corners trimmed, even at 12 players.'
              : 'Odd-shaped parcels at 12 players, rectangular otherwise.'}
        </p>
        {plan && <BoardPreview config={c} players={players} />}
        <p>
          Three discs per region. A region holds up to 18 properties. The original map is used for exactly 18.
          Set drilling difficulty before play.
        </p>
      </Fold>
      <Fold name="Economy" note={c.economy}>
        <label>
          Cash supply
          <select
            value={c.economy}
            onChange={(e) =>
              set({
                economy: e.target.value as GameConfig['economy'],
                supply:
                  e.target.value === 'custom'
                    ? Math.max(c.startingCash * c.maxPlayers, gamePlan(c, c.maxPlayers).supply)
                    : null,
              })
            }
          >
            <option value="tight">Tight · 75%</option>
            <option value="classic">Classic · 100%</option>
            <option value="generous">Generous · 125%</option>
            <option value="abundant">Abundant · 150%</option>
            <option value="custom">Custom total</option>
          </select>
        </label>
        {c.economy === 'custom' && (
          <Numeric
            label="Total supply ($)"
            n={c.supply ?? plan?.supply ?? 0}
            min={24000}
            set={(supply) => set({ supply })}
          />
        )}
        <Numeric
          label="Starting cash ($)"
          n={c.startingCash}
          min={12000}
          max={500000}
          set={(startingCash) => set({ startingCash })}
        />
        {c.economy === 'custom' && <p>The total must cover starting cash for all {c.maxPlayers} seats.</p>}
        {plan && <p>{money(plan.reserve)} remains in the bank after starting cash is dealt.</p>}
      </Fold>
    </>
  )
}

type LobbyOptions = {
  room: Snapshot
  disabled: boolean
  apply: (setup: GameSetup, publicCash: boolean) => Promise<boolean>
}
function OptionsDialog({
  setup,
  players,
  lobby,
  close,
}: {
  setup: GameSetup
  players?: number
  lobby?: LobbyOptions
  close: () => void
}) {
  const library = usePresetLibrary()
  const account = library ? accountToken() : undefined
  const [remember, setRemember] = useState(true)
  const [publicCash, shareCash] = useState(lobby?.room.publicCash ?? false)
  const [failure, setFailure] = useState('')
  const [saving, setSaving] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const [draft, change] = useState(setup)
  const [version, refresh] = useState(0)
  const c = draft.config
  const classic = c.preset === 'classic'
  const experimental = c.preset === 'tycoon' || c.preset === 'sandbox'
  const joined = lobby?.room.seats.length ?? 0
  const unchanged =
    !!lobby &&
    publicCash === lobby.room.publicCash &&
    draft.seed === undefined &&
    JSON.stringify(c) === JSON.stringify(setup.config)
  const preview =
    lobby && joined >= 2 && (!c.teamSize || teamSizes(joined).includes(c.teamSize)) ? joined : players
  const atTable = Math.min(c.maxPlayers, preview ?? c.maxPlayers)
  const set: Change = (patch) => change({ ...draft, config: { ...c, ...patch } })
  function load(value: GameSetup) {
    change(value)
    refresh(version + 1)
  }
  let error = '',
    plan: Plan | undefined
  try {
    const checked = validateSetup(draft)
    plan = gamePlan(checked.config, atTable)
    if (joined > c.maxPlayers) error = 'Keep at least ' + joined + ' seats for the players already here.'
    else if (joined === c.maxPlayers && lobby?.room.seats.every((s) => s.bot))
      error = 'Leave a seat for a human player.'
    else if (plan.errors.length) error = plan.errors.join(' ')
  } catch (e) {
    error = e instanceof Error ? e.message : 'Check your table settings.'
  }
  return (
    <dialog className="sheet opt-dialog" ref={dialog} aria-label="Game options" onCancel={close}>
      <header>
        <h2>{lobby ? 'Edit game settings' : 'Game options'}</h2>
        <button aria-label="Cancel changes" onClick={close}>
          <X />
        </button>
      </header>
      <div className="opt-body" onChange={() => setFailure('')}>
        {lobby && (
          <p className="lobby-edit-note">
            <strong>
              Room {lobby.room.code} · {joined} joined
            </strong>
            <br />
            Everyone keeps their seat and the same join code. Players must ready up again after you apply
            changes.
          </p>
        )}
        {account && (
          <>
            <Fold name="My presets" note="Account">
              <AccountPresets key={account} token={account} setup={draft} invalid={!!error} load={load} />
            </Fold>
            <Toggle
              label="Save this setup as my last applied settings"
              checked={remember}
              onChange={setRemember}
            />
            {remember && draft.seed && <p>Private settings include the seed you entered.</p>}
          </>
        )}
        <label>
          Game preset
          <select
            value={c.preset}
            data-testid="game-preset"
            onChange={(e) => load({ config: presetConfig(e.target.value as Preset) })}
          >
            {(Object.keys(names) as Preset[]).map((k) => (
              <option key={k} value={k}>
                {names[k]}
              </option>
            ))}
          </select>
        </label>
        <p>
          {classic
            ? 'Original rules and deck for up to four. Select Expanded for larger games or custom settings.'
            : experimental
              ? 'Experimental rules. Oil Tycoon starts with all ten Wildcat events. Customize them below.'
              : 'Original play on a scalable board. Choose Oil Tycoon or Sandbox for experimental events.'}
        </p>
        <Fold name="General" initial note={'Up to ' + c.maxPlayers}>
          <label>
            Maximum players
            <select
              data-testid="max-players"
              value={c.maxPlayers}
              onChange={(e) => set({ maxPlayers: Number(e.target.value) })}
            >
              {sizes(classic ? 4 : 12)}
            </select>
          </label>
          {lobby ? (
            <Toggle label="Show player cash to everyone" checked={publicCash} onChange={shareCash} />
          ) : (
            <p>
              Host the display, then join by code from a phone or desktop. Both use the same table. Solo and
              pass &amp; play use these settings too.
            </p>
          )}
          <label>
            Random seed
            <input
              value={draft.seed ?? ''}
              placeholder={
                lobby ? (draft.seed === '' ? 'New random seed' : 'Keep current seed') : 'Random by default'
              }
              autoComplete="off"
              maxLength={96}
              onChange={(e) => change({ config: c, seed: e.target.value || undefined })}
            />
          </label>
          {lobby ? (
            <>
              <Toggle
                label="Generate a new random board seed"
                checked={draft.seed === ''}
                onChange={(randomize) => change({ config: c, seed: randomize ? '' : undefined })}
              />
              <p>
                The existing seed stays private. Leave this blank to keep it or enter a new seed for testing.
              </p>
            </>
          ) : (
            <p>For reproducible tests only. Leave blank in competitive games.</p>
          )}
        </Fold>
        {classic && plan && <BoardPreview config={c} players={atTable} />}
        {!classic && (
          <>
            <BoardEconomy c={c} set={set} plan={plan} players={atTable} />
            <Fold name="Cards" note={c.deck}>
              <Deck key={version} c={c} set={set} plan={plan} />
            </Fold>
            <Fold name="Gameplay" note={c.turnSeconds ? c.turnSeconds + 's turns' : 'Unlimited'}>
              <Pacing key={version} c={c} set={set} />
            </Fold>
            {experimental && (
              <Fold name="Experimental modules" note={c.expansion ? 'Events on' : 'Events off'}>
                <Events c={c} set={set} />
              </Fold>
            )}
          </>
        )}
        <Fold name="Player assistance" note={c.assistance}>
          <p>Initial preferences for new players. Everyone can personalize their own help.</p>
          <label>
            Assistance level
            <select
              value={c.assistance}
              onChange={(e) => {
                const level = e.target.value as GameConfig['assistance']
                set({
                  assistance: level,
                  intro: level !== 'experienced',
                  hints: level !== 'experienced',
                  walkthroughs: level !== 'experienced',
                })
              }}
            >
              <option value="beginner">Beginner</option>
              <option value="standard">Standard</option>
              <option value="experienced">Experienced</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          <Toggle label="Quick-start introduction" checked={c.intro} onChange={(intro) => set({ intro })} />
          <Toggle label="Contextual hints" checked={c.hints} onChange={(hints) => set({ hints })} />
          <Toggle
            label="First-time walkthroughs"
            checked={c.walkthroughs}
            onChange={(walkthroughs) => set({ walkthroughs })}
          />
        </Fold>
        <Fold name="Testing & saved presets" note="JSON">
          <p>
            Set up computer opponents on the Solo screen or add them to a hosted lobby. For batch runs and
            diagnostics, export this configuration to the headless simulator.
          </p>
          <Presets setup={draft} load={load} invalid={!!error} />
        </Fold>
        {plan && (
          <>
            <h3>{preview ? 'Table preview' : 'At full capacity'}</h3>
            {!preview && <p>The hosted lobby recalculates these figures as players join.</p>}
            <Summary plan={plan} config={c} players={atTable} />
            {classic && <CardStats plan={plan} />}
          </>
        )}
      </div>
      <footer>
        {error || failure ? (
          <p className="opt-warning" role="alert">
            {error || failure}
          </p>
        ) : (
          plan && (
            <b>
              {atTable} players · {plan.plotCount} plots · {plan.cards.length} cards
            </b>
          )
        )}
        <button
          className="cta"
          data-testid="apply-options"
          disabled={unchanged || !!error || saving || lobby?.disabled}
          onClick={async () => {
            const next = validateSetup(draft)
            if (lobby) {
              setSaving(true)
              const accepted = await lobby.apply(next, publicCash)
              setSaving(false)
              if (!accepted) {
                setFailure('Could not save. Check the connection and current roster, then try again.')
                return
              }
            } else setupChoice.setState({ setup: next, owner: account })
            if (account && remember) {
              // Save only validated settings, and only after a hosted edit commits.
              void post('presets', { type: 'latest', setup: next }, account).catch(() => {
                if (account === accountToken())
                  warn(
                    'Game settings applied, but the last setup could not be saved to your account. Check your sign-in and connection.',
                  )
              })
            }
            close()
          }}
        >
          <Check size={18} /> {saving ? 'Saving…' : lobby ? 'Apply changes' : 'Apply options'}
        </button>
      </footer>
    </dialog>
  )
}

export function GameOptions({ players, lobby }: { players?: number; lobby?: LobbyOptions }) {
  const enabled = useExpansion()
  const selected = useTableSetup()
  const setup = lobby ? { config: lobby.room.config ?? cp } : (selected ?? { config: cp })
  const [show, open] = useState(false)
  if (!enabled) return null
  return (
    <>
      <button
        type="button"
        data-testid="game-options"
        className="opt-launch"
        disabled={lobby?.disabled}
        aria-haspopup="dialog"
        onClick={() => open(true)}
      >
        <SlidersHorizontal size={17} /> {lobby ? 'Edit game settings' : 'Game options'}
        <span>
          {setup.config.preset} · {setup.config.maxPlayers} max
        </span>
      </button>
      {show &&
        createPortal(
          <OptionsDialog setup={setup} lobby={lobby} players={players} close={() => open(false)} />,
          document.body,
        )}
    </>
  )
}
