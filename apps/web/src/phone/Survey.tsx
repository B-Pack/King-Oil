import { useBoardSelection } from '../BoardSelection'
import { useState } from 'react'
import { surveyFields } from '@king/config'
import { LockKeyhole, ScanLine } from 'lucide-react'
import type { Survey as Reading } from '@king/protocol'
import { type Controls, money, plotOf, tradingPhase } from './shared'

export function DiscoveryChoice({ room, me, act, disabled }: Omit<Controls, 'navigate'>) {
  const [choice, select] = useState<number>()
  const fields = surveyFields(room, me.id, room.surveys)
  const owned = me.plots.filter((id) => fields.has(id))
  const vacant = [...fields.keys()].filter((id) => !me.plots.includes(id))
  const plot = choice && fields.has(choice) ? choice : (owned[0] ?? vacant[0])
  useBoardSelection(({ plot }) => {
    if (disabled || !fields.has(plot)) return false
    select(plot)
    return true
  })
  if (!plot) return <p>No eligible plot. Continue to draw again.</p>
  return (
    <div className="ph-survey-offer">
      <label>
        Survey property
        <select
          data-testid="discovery-plot"
          disabled={disabled}
          value={plot}
          onChange={(e) => select(Number(e.target.value))}
        >
          {[...owned, ...vacant].map((id) => (
            <option key={id} value={id}>
              Plot {id} · {me.plots.includes(id) ? 'Owned' : 'Vacant'} · {fields.get(id)!.length} open
            </option>
          ))}
        </select>
      </label>
      <button
        data-testid="free-survey"
        className="ph-action"
        disabled={disabled}
        onClick={() => act({ type: 'freeSurvey', plot })}
      >
        Survey plot {plot} free
      </button>
      <small>Only you see the reading. Vacant land stays for sale.</small>
    </div>
  )
}

export function SurveyReport({ reading }: { reading: Reading }) {
  const source =
    reading.discoveryAt !== undefined
      ? 'Free Wildcat'
      : reading.price === undefined
        ? 'Survey'
        : reading.price
          ? money(reading.price) + ' paid'
          : 'Free survey'
  return (
    <div className="ph-survey-report" data-testid="survey-report" role="status">
      <strong>
        <LockKeyhole size={15} aria-hidden /> Private · Plot {reading.plot} · {source}
      </strong>
      <p>{reading.message}</p>
    </div>
  )
}

export function PurchaseSurvey({
  room,
  me,
  act,
  disabled,
  plot,
}: Omit<Controls, 'navigate'> & { plot: number }) {
  if (!room.config?.surveys || room.phase !== 'purchase' || !tradingPhase({ room, me })) return null
  const reading = room.surveys?.find((s) => s.plot === plot)
  if (reading) return <SurveyReport reading={reading} />
  if (!surveyFields(room, me.id, room.surveys).has(plot)) return null
  const price = room.config.surveyPrice
  const balance = (me.cash ?? 0) - price
  return (
    <div className="ph-survey-offer">
      <button
        className="ph-secondary"
        disabled={disabled || balance < 0}
        data-testid="survey-before-buy"
        onClick={() => act({ type: 'survey', plot })}
      >
        <ScanLine size={18} aria-hidden /> Survey plot {plot} · {price ? money(price) : 'Free'}
      </button>
      <small className={balance < plotOf(plot, room).price ? 'ph-loss' : undefined}>
        {balance < 0
          ? 'Insufficient cash for a survey.'
          : balance < plotOf(plot, room).price
            ? 'After this survey you would not have enough cash to buy this plot.'
            : 'Optional private reading. Buying the plot is a separate choice.'}
      </small>
    </div>
  )
}

export function Survey({ room, me, act, disabled }: Controls) {
  const [choice, select] = useState<number>()
  if (!room.config?.surveys || me.eliminated || room.phase === 'finished') return null
  const price = room.config.surveyPrice
  const fields = surveyFields(room, me.id, room.surveys)
  const available = [
    ...me.plots.filter((id) => fields.has(id)),
    ...[...fields.keys()].filter((id) => !me.plots.includes(id)),
  ]
  const plot = choice && available.includes(choice) ? choice : available[0]
  const allowed = tradingPhase({ room, me }) && room.phase !== 'debt'
  return (
    <article className="ph-plan" data-testid="surveys">
      <h2>Private surveys</h2>
      <p>
        Survey your own land or check a vacant plot before buying. One reading per property with four or more
        open sites. Results are uncertain and cover the whole plot.
      </p>
      {room.surveys
        ?.slice()
        .reverse()
        .map((s) => (
          <SurveyReport reading={s} key={s.plot} />
        ))}
      {plot && allowed ? (
        <>
          <label>
            Property
            <select value={plot} onChange={(e) => select(Number(e.target.value))}>
              {available.map((id) => (
                <option key={id} value={id}>
                  Plot {id} · {me.plots.includes(id) ? 'Owned' : 'For sale'}
                </option>
              ))}
            </select>
          </label>
          <button
            data-testid="survey"
            className="ph-secondary"
            disabled={disabled || price > (me.cash ?? 0)}
            onClick={() => act({ type: 'survey', plot })}
          >
            Survey plot {plot} · {price ? money(price) : 'Free'}
          </button>
          {price > (me.cash ?? 0) && <small>Insufficient cash to pay for a survey.</small>}
        </>
      ) : (
        <small>
          {!plot ? 'No eligible property.' : 'Available during your regular turn, after mandatory choices.'}
        </small>
      )}
    </article>
  )
}
