import { createContext, useContext, useEffect, useState, type CSSProperties } from 'react'
import { colours, fireLoss, drawsAgain, eventRegistry } from '@king/config'
import {
  TrendingUp,
  Landmark,
  Wrench,
  MapPin,
  BadgeDollarSign,
  Fuel,
  TrendingDown,
  Cog,
  ClipboardList,
  Ban,
} from 'lucide-react'
import type { Snapshot, Card } from '@king/protocol'
import { now } from './session'
import { marks as symbols, inkOn, effectLabel } from './PlayerKey'
import './draw.css'

export const Motion = createContext(false)
const spinTime = 2600
export function useDrawing(room: Snapshot | null, reduced?: boolean) {
  const disabled = useContext(Motion)
  const at = room?.hold?.kind === 'drawOrder' ? room.hold.at : 0
  const [, tick] = useState(0)
  useEffect(() => {
    if (!at || disabled || reduced) return
    const id = setTimeout(() => tick((v) => v + 1), Math.max(1, at + spinTime - now() + 10))
    return () => clearTimeout(id)
  }, [at, disabled, reduced])
  return !!at && !disabled && !reduced && now() < at + spinTime
}
export function DrawOrder({ room }: { room: Snapshot }) {
  const drawing = useDrawing(room)
  const index = room.seats.findIndex((p) => p.id === room.active)
  const angle = 360 / room.seats.length,
    end = 1440 - angle * index
  const rad = (angle * Math.PI) / 360,
    x = 89 * Math.sin(rad),
    y = -89 * Math.cos(rad)
  const [delay] = useState(() => Math.min(0, (room.hold?.at ?? 0) - now()))
  return (
    <div className="opening-wheel" data-testid="draw-order">
      <svg role="img" aria-label="First property draw" viewBox="-116 -117 232 226">
        <defs>
          <linearGradient id="wheel-brass" x2=".4" y2="1">
            <stop stopColor="#fff4b8" />
            <stop offset=".28" stopColor="#eab751" />
            <stop offset=".57" stopColor="#af692b" />
            <stop offset=".86" stopColor="#f0be55" />
            <stop offset="1" stopColor="#a16023" />
          </linearGradient>
        </defs>
        <circle r="105" cy="3" fill="#66351a" />
        <circle r="104" fill="url(#wheel-brass)" stroke="#935822" strokeWidth="1.5" />
        <circle r="97" fill="#153d30" />
        <g
          className={drawing ? 'spinning' : ''}
          style={
            {
              '--end': end + 'deg',
              transform: 'rotate(' + end + 'deg)',
              animationDelay: delay + 'ms',
            } as CSSProperties
          }
        >
          {room.seats.map((p, i) => {
            const ink = inkOn(p.colour)
            return (
              <g key={p.id} transform={'rotate(' + angle * i + ')'}>
                <path
                  d={'M0 0L-' + x + ' ' + y + ' A89 89 0 0 1 ' + x + ' ' + y + 'Z'}
                  fill={colours[p.colour]}
                  stroke="#143a2e"
                  strokeWidth="2"
                />
                <text
                  y="-49"
                  fontSize={Math.min(30, 218 / room.seats.length)}
                  fill={ink}
                  textAnchor="middle"
                  fontFamily="Alfa Slab One, serif"
                >
                  {i + 1}
                </text>
                <text y="-32" fill={ink} fontSize="14" textAnchor="middle">
                  {symbols[p.colour]}
                </text>
              </g>
            )
          })}
          {Array.from({ length: 48 }, (_, i) => (
            <circle key={i} cx="0" cy="-93" r="1.65" fill="#f9dc8b" transform={'rotate(' + i * 7.5 + ')'} />
          ))}
        </g>
        <circle r="23" fill="#153d30" stroke="url(#wheel-brass)" strokeWidth="4" />
        <path d="M0 -14 Q-19 9 0 12 Q19 9 0 -14" fill="url(#wheel-brass)" />
        <path d="M-12 -108 Q0 -119 12 -108 L0 -79Z" fill="#153d30" stroke="#ffe4a1" strokeWidth="2" />
        <circle cy="-103" r="4.5" fill="url(#wheel-brass)" />
      </svg>
      <div className="wheel-key" data-many={room.seats.length > 6}>
        {room.seats.map((p, i) => (
          <span key={p.id} className={!drawing && i === index ? 'chosen' : ''}>
            <b
              style={{
                background: colours[p.colour],
                color: inkOn(p.colour),
              }}
            >
              {i + 1}
            </b>
            {p.name}
          </span>
        ))}
      </div>
      <strong data-testid="first-buyer" aria-live="polite">
        {drawing ? 'Drawing for first pick…' : room.seats[index]?.name + ' buys first'}
      </strong>
    </div>
  )
}
const eventIcons = {
  boom: TrendingUp,
  grant: Landmark,
  technology: Wrench,
  discovery: MapPin,
  rebate: BadgeDollarSign,
  shortage: Fuel,
  crash: TrendingDown,
  failure: Cog,
  inspection: ClipboardList,
  moratorium: Ban,
}
export function Wildcat({ card }: { card: Card }) {
  const reduced = useContext(Motion)
  const special = eventRegistry.find((e) => e.id === card.event)
  const Icon = special && eventIcons[special.id]
  return (
    <div
      className={'wildcat-stock' + (reduced ? '' : ' turn-card')}
      data-testid="wildcat-card"
      data-event={special?.id}
    >
      {special ? (
        <>
          <strong>
            Wildcat ·{' '}
            {special.target === 'region' ? 'Regional' : special.target === 'global' ? 'Global' : 'Company'}
          </strong>
          {Icon && <Icon size="1.9em" aria-hidden />}
          <b>{special.name}</b>
          <span>{special.description}</span>
          {!!card.value && <b>{effectLabel(card.value, special.unit)}</b>}
          <small>
            {drawsAgain(special.id) ? (
              <>
                <strong>Draw again</strong>Continue, then draw another Wildcat.
              </>
            ) : (
              'No drilling or purchase'
            )}
          </small>
        </>
      ) : card.kind === 'fire' ? (
        <>
          <b>Fire damage</b>
          {['1 to 5', '6 to 10', '11 or more'].map((range, i) => (
            <div key={i}>
              <hr />
              {range} wells
              <br />
              <b>
                Cap {fireLoss(5 * i + 1)} {i ? 'wells' : 'well'}
              </b>
            </div>
          ))}
        </>
      ) : (
        <>
          {card.kind === 'royalty' ? (
            <>
              <b>Royalty</b>
              <b>${card.rate.toLocaleString('en-US')}</b>
              <span>per producing well</span>
            </>
          ) : (
            <b>
              $500 for oil
              <br />
              depletion
              <br />
              allowance
            </b>
          )}
          <hr />
          Drill
          <div>
            <em>1</em>
            {card.max > 1 && (
              <>
                {' '}
                {card.max === 2 ? 'or' : 'to'} <em>{card.max}</em>
              </>
            )}
          </div>
          {card.max > 1 ? 'wells' : 'well'}
          <hr />
          Property<b>{card.purchase ? 'One' : 'None'}</b>for sale
        </>
      )}
    </div>
  )
}
