import { useEffect, useState } from 'react'
import { BookOpen, Lightbulb, X } from 'lucide-react'
import type { Assistance, Snapshot } from '@king/protocol'
import { useSession } from './session'
import {
  guideData,
  helpScope,
  hintFor,
  levelDefaults,
  lessons,
  preferences,
  settings,
  standard,
  activeTips,
  type HelpPrefs,
} from './assistance'
import './help.css'

export type HelpPage = 'quick' | 'reference' | 'assistance' | 'tips' | 'book' | number
const openHelp = (detail: HelpPage) => window.dispatchEvent(new CustomEvent('king-guide', { detail }))
export function usePrefs(room: Snapshot | null) {
  const seat = useSession((s) => s.seatId)
  const key = room ? helpScope(room, seat) : 'king-oil:help:v1'
  const [, tick] = useState(0)
  useEffect(() => {
    const update = () => tick((n) => n + 1)
    window.addEventListener('king-assistance', update)
    return () => window.removeEventListener('king-assistance', update)
  }, [])
  const prefs = preferences(room?.config ?? standard, key)
  const save = (value: HelpPrefs) => {
    localStorage.setItem(key, JSON.stringify(value))
    window.dispatchEvent(new Event('king-assistance'))
  }
  return { key, prefs, save }
}
function Intro({
  room,
  close,
  open,
}: {
  room: Snapshot | null
  close: () => void
  open: (v: HelpPage) => void
}) {
  const { prefs, save } = usePrefs(room)
  return (
    <div className="ko-intro">
      <h3>Welcome to King Oil!</h3>
      <p>Run an oil company. Grow your income while keeping enough cash to pay your bills.</p>
      <ol>
        {guideData(room).quick.map(([title, text]) => (
          <li key={title}>
            <strong>{title}</strong> {text}
          </li>
        ))}
      </ol>
      <label>
        <input
          type="checkbox"
          checked={prefs.hints}
          onChange={(e) => save({ ...prefs, hints: e.target.checked })}
        />
        Show me gameplay hints
      </label>
      <label>
        <input
          type="checkbox"
          checked={!prefs.intro}
          onChange={(e) => save({ ...prefs, intro: !e.target.checked })}
        />
        Do not show this automatically again
      </label>
      <div>
        <button className="ko-primary" onClick={close}>
          Start playing
        </button>{' '}
        <button onClick={() => open('book')}>View full rulebook</button>
      </div>
    </div>
  )
}

export function HelpPanel({
  room,
  tab,
  open,
  close,
}: {
  room: Snapshot | null
  tab: HelpPage
  open: (v: HelpPage) => void
  close: () => void
}) {
  const { prefs, save, key } = usePrefs(room)
  const [reset, setReset] = useState(false)
  if (tab === 'quick') return <Intro {...{ room, close, open }} />
  if (tab === 'tips')
    return (
      <>
        <h3>Strategic tips</h3>
        {activeTips(room).map((t) => (
          <button key={t.text} className="ko-topic" onClick={() => open(t.page)}>
            {t.text}
          </button>
        ))}
      </>
    )
  if (tab === 'reference')
    return (
      <>
        <h3>Quick reference</h3>
        {guideData(room).reference.map(([page, title, body]) => (
          <button key={title} className="ko-topic" onClick={() => open(page)}>
            <strong>{title}</strong>
            {body}
          </button>
        ))}
      </>
    )
  return (
    <div className="ko-settings">
      <h3>Player assistance</h3>
      <p>These choices stay on this device. They never change your turn, the rules or required notices.</p>
      <div className="ko-levels">
        {(['beginner', 'standard', 'experienced', 'custom'] as Assistance[]).map((l) => (
          <button
            key={l}
            aria-pressed={prefs.level === l}
            onClick={() => save(l === 'custom' ? { ...prefs, level: l } : levelDefaults(l))}
          >
            {l}
          </button>
        ))}
      </div>
      {(Object.keys(settings) as (keyof typeof settings)[]).map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={prefs[k]}
            onChange={(e) => save({ ...prefs, level: 'custom', [k]: e.target.checked })}
          />
          {settings[k]}
        </label>
      ))}
      <button
        onClick={() => {
          localStorage.removeItem(key + ':seen')
          setReset(true)
          window.dispatchEvent(new Event('king-assistance'))
        }}
      >
        {reset ? 'Explanations reset' : 'Reset first-time explanations'}
      </button>
    </div>
  )
}

function saveSeen(scope: string, id: string) {
  const list = new Set((localStorage.getItem(scope + ':seen') ?? '').split(',').filter(Boolean))
  list.add(id)
  localStorage.setItem(scope + ':seen', [...list].join(','))
}
function seen(scope: string, id: string) {
  return localStorage
    .getItem(scope + ':seen')
    ?.split(',')
    .includes(id)
}
export function Hints({
  room,
  seatId,
  pipelines,
}: {
  room: Snapshot
  seatId: string
  pipelines?: () => void
}) {
  function explore(page: number) {
    // Agreement chapters are configuration-dependent, unlike the base pipeline page.
    if (pipelines && (page === 5 || (page >= 12 && lessons(room)[page - 12]?.id === 'agreement'))) pipelines()
    else openHelp(page)
  }
  const { key, prefs } = usePrefs(room)
  const target = useSession((s) => s.target)
  const [intro, show] = useState(
    () => prefs.intro && !sessionStorage.getItem(key + ':intro:' + room.code) && room.turn === 0,
  )
  const [dismissed, dismiss] = useState('')
  const me = room.seats.find((s) => s.id === seatId)
  const next = hintFor(room, seatId, target)
  const first = !!next && prefs.walkthroughs && !seen(key, next.id)
  const id = next?.id
  const appearance = [room.code, room.turn, id].join('/')
  const [initial, setInitial] = useState('')
  const opening =
    room.phase === 'lobby'
      ? !me?.ready
      : room.hold?.kind === 'drawOrder' || (room.phase === 'land' && !me?.plots.length && !room.idleDeadline)
  const welcome = intro && opening && !room.paused && prefs.intro
  const hidden =
    room.paused || me?.eliminated || room.phase === 'finished' || !!room.offer || dismissed === appearance
  useEffect(() => {
    if (id && first && !welcome && !hidden) {
      setInitial(appearance)
      saveSeen(key, id)
    }
  }, [key, id, appearance, first, welcome, hidden])
  const close = () => {
    show(false)
    sessionStorage.setItem(key + ':intro:' + room.code, '1')
  }
  if (welcome)
    return (
      <aside className="ko-welcome" data-testid="welcome">
        <div>
          <button onClick={() => openHelp('quick')}>
            <BookOpen size={16} /> Quick start
          </button>
          <button onClick={close} aria-label="Skip introduction">
            <X size={16} />
          </button>
        </div>
        <div className="ko-intro-body">
          <Intro room={room} close={close} open={openHelp} />
        </div>
      </aside>
    )
  if (hidden) return null
  const expanded = prefs.walkthroughs && (first || initial === appearance)
  if (!next) {
    if (!prefs.tips || !room.turn || room.active === seatId || room.auction || room.hold) return null
    const tips = activeTips(room)
    const t = tips[room.turn % tips.length]
    return (
      <aside className="ko-hint">
        <button onClick={() => explore(t.page)}>Tip · {t.text}</button>
        <button aria-label="Dismiss tip" onClick={() => dismiss(appearance)}>
          <X size={15} />
        </button>
      </aside>
    )
  }
  if (!prefs.hints && !expanded && !prefs.highlight) return null
  return (
    <aside className="ko-hint" data-testid="hint" data-highlight={prefs.highlight ? next.control : undefined}>
      <button onClick={() => explore(next.page)}>
        <Lightbulb size={16} />
        <span>
          <b>
            {next.required ? 'Required · ' : ''}
            {next.title}
          </b>{' '}
          {prefs.hints && next.text} {(expanded || prefs.level === 'beginner') && next.detail}
        </span>
      </button>
      <button aria-label="Dismiss hint" onClick={() => dismiss(appearance)}>
        <X size={16} />
      </button>
    </aside>
  )
}
