import { companyMarks, type CompanyMark } from '@king/protocol'
import { CompanyLogo } from './CompanyLogo'
import { getProfile } from './account/Social'
import { accountToken } from './account'
import { useState, useEffect, useRef } from 'react'
import { ArrowRight, Bot, Gauge, House, Play } from 'lucide-react'
import { colours, drillingOdds } from '@king/config'
import type { BotSpeed, Colour, Difficulty } from '@king/protocol'
import { open, resume, saved, useSession } from './session'
import './setup.css'

export const marks = { red: '●', blue: '◆', yellow: '▲', white: '■' }

export function DifficultySelect({
  value,
  label,
  testId,
  disabled,
  change,
}: {
  value: Difficulty
  label: string
  testId: string
  disabled: boolean
  change: (difficulty: Difficulty) => void
}) {
  return (
    <select
      className="game-choice"
      aria-label={label}
      data-testid={testId}
      value={value}
      disabled={disabled}
      onChange={(e) => change(e.target.value as Difficulty)}
    >
      <option value="easy">Easy</option>
      <option value="medium">Medium</option>
      <option value="hard">Hard</option>
    </select>
  )
}

export function ComputerSpeed({
  value,
  testId,
  disabled,
  change,
}: {
  value: BotSpeed
  testId: string
  disabled: boolean
  change: (speed: BotSpeed) => void
}) {
  return (
    <label className="computer-option">
      <span>
        <Gauge size={18} aria-hidden /> Computer speed
      </span>
      <select
        className="game-choice"
        data-testid={testId}
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value as BotSpeed)}
      >
        <option value="normal">Normal</option>
        <option value="fast">Fast</option>
      </select>
    </label>
  )
}

export function DrillingLevel({
  value,
  disabled,
  change,
}: {
  value: Difficulty
  disabled: boolean
  change: (level: Difficulty) => void
}) {
  return (
    <label className="computer-option field-level">
      <span>Drilling odds</span>
      <select
        aria-label="Drilling difficulty"
        data-testid="drilling-level"
        className="game-choice"
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value as Difficulty)}
      >
        {(['easy', 'medium', 'hard'] as const).map((level) => (
          <option value={level} key={level}>
            {{ easy: 'Easy', medium: 'Medium', hard: 'Hard · Original' }[level]} · {drillingOdds[level]}% oil
          </option>
        ))}
      </select>
    </label>
  )
}

type Setup = { mode: 'solo'; publicCash: boolean } | { mode: 'join'; code: string }

export function PlayerSetup(props: Setup & { extended: boolean }) {
  const solo = props.mode === 'solo'
  const [colour, set] = useState<Colour>('red')
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [mark, setMark] = useState<CompanyMark>('derrick')
  const edited = useRef(false)
  useEffect(() => {
    const token = accountToken()
    if (!props.extended || !token) return
    let alive = true
    void getProfile(token)
      .then((profile) => {
        if (!alive || edited.current) return
        setName(profile.nickname)
        setCompany(profile.company)
        setMark(profile.mark)
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [props.extended])
  const [invite, setCode] = useState(solo ? '' : props.code)
  const [count, setCount] = useState(1)
  const [levels, setLevels] = useState<Difficulty[]>(['medium', 'medium', 'medium'])
  const [speed, setSpeed] = useState<BotSpeed>('normal')
  const [drilling, setDrilling] = useState<Difficulty>('hard')
  const bots = levels.slice(0, count)
  const busy = useSession((s) => s.busy)
  const last = saved()
  return (
    <form
      className={'paper join' + (solo ? ' solo-form' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        const player = {
          name: name.trim() || 'Player',
          colour,
          mark: props.extended ? mark : undefined,
          company: company.trim() || undefined,
        }
        if (solo) open({ type: 'solo', ...player, publicCash: props.publicCash, bots, speed, drilling })
        else open({ type: 'join', ...player, code: invite })
      }}
    >
      {solo ? (
        <header>
          <span className="smallbrand">KING OIL</span>
          <a href="#/" aria-label="Back to home">
            <House size={20} />
          </a>
        </header>
      ) : (
        <div className="smallbrand">KING OIL</div>
      )}
      <h1>{solo ? 'Play solo' : 'Join a game'}</h1>
      {!solo && (
        <label>
          Room code
          <input
            autoComplete="off"
            name="code"
            placeholder="ABC123"
            pattern="[A-Z2-9]{6}"
            value={invite}
            onChange={(e) =>
              setCode(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z2-9]/g, '')
                  .slice(0, 6),
              )
            }
            required
          />
        </label>
      )}
      <label>
        Player name
        <input
          autoComplete="nickname"
          name="name"
          maxLength={24}
          value={name}
          placeholder={solo ? 'Player' : 'Your name'}
          onChange={(e) => {
            edited.current = true
            setName(e.target.value)
          }}
          required={!solo}
        />
      </label>
      <label>
        Company name (optional)
        <input
          autoComplete="organization"
          name="company"
          maxLength={40}
          value={company}
          placeholder="Your company"
          onChange={(e) => {
            edited.current = true
            setCompany(e.target.value)
          }}
        />
      </label>
      {props.extended && (
        <fieldset className="company-picker">
          <legend>Company logo</legend>
          <div>
            {companyMarks.map((m) => (
              <button
                type="button"
                key={m}
                title={m}
                aria-label={m + ' logo'}
                aria-pressed={mark === m}
                onClick={() => {
                  edited.current = true
                  setMark(m)
                }}
              >
                <CompanyLogo mark={m} />
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend>Player colour</legend>
        <div className="swatches">
          {Object.keys(marks).map((key) => {
            const value = key as Colour
            return (
              <button
                type="button"
                key={key}
                aria-pressed={value === colour}
                aria-label={key}
                onClick={() => set(value)}
              >
                <span style={{ color: colours[value] }}>{marks[value]}</span>
                {key}
              </button>
            )
          })}
        </div>
      </fieldset>
      {solo && (
        <>
          <div className="opponent-count" role="group" aria-label="Number of computer players">
            <span>Computer players</span>
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={count === n}
                data-testid={'bot-count-' + n}
                onClick={() => setCount(n)}
              >
                {n}
              </button>
            ))}
          </div>
          {bots.map((value, i) => (
            <label key={i} className="computer-option">
              <span>
                <Bot size={18} aria-hidden /> Computer {i + 1}
              </span>
              <DifficultySelect
                label={'Difficulty for computer ' + (i + 1)}
                testId={'solo-difficulty-' + (i + 1)}
                value={value}
                disabled={busy}
                change={(level) => setLevels(levels.map((v, index) => (index === i ? level : v)))}
              />
            </label>
          ))}
          <DrillingLevel disabled={busy} value={drilling} change={setDrilling} />
          <ComputerSpeed value={speed} testId="solo-speed" disabled={busy} change={setSpeed} />
        </>
      )}
      <button
        className="cta"
        data-testid={solo ? 'start-solo' : undefined}
        disabled={busy || (!solo && (!name.trim() || invite.length !== 6))}
      >
        {solo ? (
          <>
            <Play /> Start solo game
          </>
        ) : (
          <>
            Join room <ArrowRight />
          </>
        )}
      </button>
      {!solo && last?.seatId && last.code === invite && (
        <button className="plain" type="button" onClick={() => resume(last)}>
          Resume my seat
        </button>
      )}
      {!solo && (
        <a href="#/" className="plain">
          Back to home
        </a>
      )}
    </form>
  )
}
