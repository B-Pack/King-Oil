import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { colours } from '@king/config'
import { marks } from './PlayerKey'
import type { Replay } from '@king/protocol'
import { FieldMap } from './phone/Map'
import { money, signed } from './phone/shared'
import { replayAt } from './replay'
import './replay.css'

const turnName = (turn: number) => (turn ? 'Turn ' + turn : 'Setup')

export function GameReplay({ replay, exit, back }: { replay: Replay; exit: () => void; back: string }) {
  const { history, seats } = replay
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const start = useRef<HTMLButtonElement>(null)
  const turns = useMemo(() => [...new Set(history.map((f) => f.turn))], [history])
  const current = history[step]
  const state = useMemo(() => replayAt(replay, step), [replay, step])
  const last = history.length - 1
  function seek(next: number) {
    setPlaying(false)
    setStep(next)
  }
  useEffect(() => {
    start.current?.focus()
    start.current?.closest('dialog')?.scrollTo(0, 0)
    const pause = () => {
      if (document.hidden) setPlaying(false)
    }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (step + 1 >= last) setPlaying(false)
      setStep(Math.min(last, step + 1))
    }, 2200 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, speed, last])

  const label = playing ? 'Pause' : step === last ? 'Play again' : 'Play'
  return (
    <div className="game-replay">
      <div className="replay-nav">
        <button data-testid="replay-exit" ref={start} onClick={exit}>
          <ArrowLeft size={17} /> {back}
        </button>
        <b>Game replay</b>
      </div>
      <div className="replay-layout">
        <div className="replay-board" data-testid="replay-map">
          <FieldMap
            room={state}
            navigate
            target={current.board?.owners?.length ? { plot: current.board.owners[0][0] } : null}
            highlight={current.board?.strikes?.map((s) => s.siteId)}
          />
        </div>
        <div className="replay-console">
          <div className="replay-toolbar">
            <select
              aria-label="Jump to turn"
              value={current.turn}
              onChange={(e) => seek(history.findIndex((f) => f.turn === Number(e.target.value)))}
            >
              {turns.map((turn) => (
                <option key={turn} value={turn}>
                  {turnName(turn)}
                </option>
              ))}
            </select>
            <b>
              Action {step + 1} / {history.length}
            </b>
          </div>
          <input
            aria-label="Replay action"
            aria-valuetext={turnName(current.turn) + ', action ' + (step + 1)}
            data-testid="replay-step"
            type="range"
            min={0}
            max={last}
            value={step}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <div className="replay-controls">
            <button aria-label="Previous action" disabled={!step} onClick={() => seek(step - 1)}>
              <ChevronLeft />
            </button>
            <button
              className="replay-play"
              data-testid="replay-play"
              onClick={() => {
                if (step === last) setStep(0)
                setPlaying(!playing)
              }}
            >
              {playing ? <Pause size={17} /> : step === last ? <RotateCcw size={17} /> : <Play size={17} />}
              {label}
            </button>
            <button aria-label="Next action" disabled={step === last} onClick={() => seek(step + 1)}>
              <ChevronRight />
            </button>
            <select
              aria-label="Replay speed"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
            >
              {[1, 2, 4].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </div>
          <p className="replay-event" aria-live={playing ? 'off' : 'polite'}>
            {current.event}
          </p>
          <div className="replay-bank">
            <b>Cash held</b>
            <span>Bank {money(current.bank)}</span>
          </div>
          <div className="replay-seats">
            {seats.map(({ id, colour, name }) => {
              const player = current.players.find((p) => p.seatId === id)!
              const before = history[step - 1]?.players.find((p) => p.seatId === id)
              const diff = player.cash - (before?.cash ?? player.cash)
              return (
                <div key={id}>
                  <span>
                    <i style={{ background: colours[colour] }} />
                    {seats.length > 4 ? marks[colour] + ' ' : ''}
                    {name}
                  </span>
                  <strong>{player.eliminated ? 'Bankrupt' : money(player.cash)}</strong>
                  {diff !== 0 && <small className={diff < 0 ? 'out' : ''}>{signed(diff)}</small>}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
