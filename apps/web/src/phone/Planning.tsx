import { createContext, useContext, useState } from 'react'
import { available, describe, options, type Intent } from './planning'
import type { Table } from './shared'
import { useSession } from '../session'

type State = [Intent[], (actions: Intent[]) => void]
export const PrivatePlans = createContext<State>([[], () => {}])

export function Queue({ room, me }: Table) {
  const [queue, set] = useContext(PrivatePlans)
  const [choice, select] = useState('')
  if (!room.config?.planning || me.eliminated || room.phase === 'finished') return null
  const candidates = options(room, me)
  const ids = new Set(candidates.map((a) => JSON.stringify(a)))
  const choices = candidates.filter((a) => !queue.some((q) => JSON.stringify(q) === JSON.stringify(a)))
  const selected = choices.find((a) => JSON.stringify(a) === choice) ?? choices[0]
  return (
    <article className="ph-plan" data-testid="plan">
      <h2>Private plans</h2>
      {room.planUntil && (
        <p>
          Everyone plans now. Earlier turns take priority. Nothing is reserved or spent. Confirm eligible
          actions on your turn.
        </p>
      )}
      <p>
        Plan up to six actions. Pick a plot now and choose a site on your turn, or plan an exact site.
        Reloading, leaving or passing the device clears the list.
      </p>
      {queue.map((a) => (
        <div className="ph-row" key={JSON.stringify(a)}>
          <div>
            {describe(room, me, a)}
            {!ids.has(JSON.stringify(a)) && <small className="ph-loss">No longer available</small>}
          </div>
          <button className="ph-link" onClick={() => set(queue.filter((b) => a !== b))}>
            Remove
          </button>
        </div>
      ))}
      {selected && queue.length < 6 && (
        <>
          <label>
            Intended action
            <select value={JSON.stringify(selected)} onChange={(e) => select(e.target.value)}>
              {choices.map((a) => (
                <option key={JSON.stringify(a)} value={JSON.stringify(a)}>
                  {describe(room, me, a)}
                </option>
              ))}
            </select>
          </label>
          <button
            className="ph-secondary"
            data-testid="add-plan"
            onClick={() => {
              set([...queue, selected])
              select('')
            }}
          >
            Add to plan
          </button>
        </>
      )}
    </article>
  )
}

export function PlannedAction({
  room,
  me,
  send,
  disabled,
  follow,
  choosePlot,
}: { follow: () => void; choosePlot: (plot: number) => void } & Pick<
  Table,
  'room' | 'me' | 'send' | 'disabled'
>) {
  const [queue, set] = useContext(PrivatePlans)
  const busy = useSession((s) => s.busy)
  const action = queue.find((a) => available(room, me, a))
  if (!action) return null
  return (
    <div className="ph-queued" key={JSON.stringify(action)}>
      <b>Planned · {describe(room, me, action)}</b>
      <button
        className="ph-link"
        disabled={busy || disabled}
        onClick={() => set(queue.filter((a) => a !== action))}
      >
        Remove
      </button>
      <button
        className="ph-secondary"
        disabled={busy || disabled}
        data-testid="confirm-plan"
        onClick={async () => {
          const live = useSession.getState()
          if (live.room !== room || live.seatId !== me.id || !available(room, me, action)) return
          if (action.type === 'drillPlot') {
            choosePlot(action.plot)
            set(queue.filter((a) => a !== action))
            return
          }
          if (await send(action)) {
            set(queue.filter((a) => a !== action))
            follow()
          }
        }}
      >
        {action.type === 'drillPlot' ? 'Choose site' : 'Confirm'}
      </button>
    </div>
  )
}
