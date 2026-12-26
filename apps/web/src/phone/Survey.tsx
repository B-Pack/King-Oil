import { useState } from 'react'
import { openSites } from '@king/config'
import { type Controls, money, tradingPhase } from './shared'

export function Survey({ room, me, act, disabled }: Controls) {
  const [choice, select] = useState<number>()
  if (!room.config?.surveys || me.eliminated || room.phase === 'finished') return null
  const price = room.config.surveyPrice
  const open = openSites(room, me.id)
  const available = me.plots.filter(
    (plot) => !room.surveys?.some((s) => s.plot === plot) && open.filter((s) => s.plot === plot).length >= 4,
  )
  const plot = choice && available.includes(choice) ? choice : available[0]
  const allowed = tradingPhase({ room, me }) && room.phase !== 'debt'
  return (
    <article className="ph-plan" data-testid="surveys">
      <h2>Private surveys</h2>
      <p>
        One reading per property with four or more open sites. Results are uncertain and cover the whole plot.
      </p>
      {room.surveys?.map((s) => (
        <p className="ph-callout" key={s.plot}>
          <b>Plot {s.plot}</b> · {s.message}
        </p>
      ))}
      {plot && allowed ? (
        <>
          <label>
            Property
            <select value={plot} onChange={(e) => select(Number(e.target.value))}>
              {available.map((id) => (
                <option key={id} value={id}>
                  Plot {id}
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
            Survey plot {plot} · {money(price)}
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
