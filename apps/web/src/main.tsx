import { lazy, Suspense, useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BookOpen, Check, Minus, Plus, RotateCcw, Scan, Settings, Volume2, VolumeX, X } from 'lucide-react'
import type { BoardProps, ScreenProps } from './contract'
import type { Preview } from '@king/protocol'
import { useSession, preview, send, leave, now, resume, saved, warn } from './session'
import { Inspect, GamePanel, Join, Title } from './Panel'
import { Guide } from './Guide'
import { Report, useReport } from './Report'
import { Motion, useDrawing } from './DrawOrder'
import { tabletop } from './wood'
import '@fontsource/alfa-slab-one/latin-400.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import './style.css'

const Board = lazy(() => import('./board/Board'))
const Phone = lazy(() => import('./phone/Phone'))
const prefsKey = 'king-oil:preferences'
const defaults = {
  muted: false,
  vibration: false,
  fast: false,
  reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  economy: false,
  publicCash: true,
}
type Prefs = typeof defaults
function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      className="sheet"
      ref={ref}
      onCancel={close}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <button onClick={close} aria-label="Close">
            <X />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}

function Wood() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) tabletop(ref.current)
  }, [])
  return (
    <div className="wood">
      <canvas ref={ref} />
    </div>
  )
}

function App() {
  const { room, seatId, connected, error, target } = useSession()
  const [prefs, setPrefs] = useState<Prefs>(() => ({
    ...defaults,
    ...JSON.parse(localStorage.getItem(prefsKey) || '{}'),
  }))
  const [modal, setModal] = useState<'rules' | 'settings' | null>(null)
  const [route, navigate] = useState(location.hash)
  const [selection, select] = useState<Preview>(null)
  const [view, move] = useState<BoardProps['view']>({ mode: 'reset', key: 0 })
  const [skipped, skipTo] = useState(0)
  const [narrow] = useState(() => window.matchMedia('(max-width:720px)').matches)
  const [explore, setExplore] = useState(false)
  const awaitingDraw = useDrawing(room, prefs.reduced)
  const report = useReport()
  const complete = room?.phase === 'finished' && !!room.report
  useEffect(() => {
    if (complete) {
      setModal(null)
      useReport.getState().open()
    } else useReport.getState().close()
  }, [complete])
  const last = room?.hold?.kind === 'drill' ? room.strikes.at(-1) : undefined
  const duration = prefs.fast ? 1800 : 5000
  const animation = last && last.at !== skipped && !prefs.reduced && now() < last.at + duration ? last : null
  const skip = () => skipTo(last?.at || 0)
  useEffect(() => {
    if (!animation) return
    const t = setTimeout(() => skipTo(animation.at), Math.max(1, animation.at + duration - now()))
    return () => clearTimeout(t)
  }, [animation, duration])
  useEffect(() => {
    const change = () => {
      navigate(location.hash)
      select(null)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    const session = saved()
    if (!room && route === location.hash && route.startsWith('#/room/') && session?.code === route.slice(7))
      resume(session)
    if (room && route !== '#/room/' + room.code && location.hash !== '#/room/' + room.code) leave()
  }, [route, room?.code])
  useEffect(() => {
    if (!error) return
    const id = setTimeout(() => warn(''), 5500)
    return () => clearTimeout(id)
  }, [error])
  useEffect(() => {
    select(null)
  }, [room?.revision])
  const toggle = (key: keyof Prefs) => {
    const value = { ...prefs, [key]: !prefs[key] }
    localStorage.setItem(prefsKey, JSON.stringify(value))
    setPrefs(value)
  }
  const controls = { settings: () => setModal('settings'), rules: () => setModal('rules') }
  const active = target || selection
  const joining = !room && route.startsWith('#/join')
  const resuming = !room && route.startsWith('#/room/') && saved()?.code === route.slice(7)
  const screen: ScreenProps | null = room
    ? {
        room,
        seatId,
        awaitingDraw,
        vibration: prefs.vibration,
        reduced: prefs.reduced,
        connected,
        send,
        preview,
        target,
        exit: leave,
        animation,
        skip,
        duration,
        now,
        ...controls,
      }
    : null
  const tv = !!room && !seatId
  const showBoard = tv || !narrow || explore
  const camera = (mode: BoardProps['view']['mode'], name: string, icon: ReactNode) => (
    <button
      aria-label={name}
      title={name}
      onClick={() => {
        move({ mode, key: view.key + 1 })
        select(null)
      }}
    >
      {icon}
    </button>
  )
  return (
    <Motion.Provider value={prefs.reduced}>
      {screen && seatId ? (
        <Suspense fallback={<div className="loading">Connecting to the table…</div>}>
          <Phone {...screen} />
        </Suspense>
      ) : resuming ? (
        <div className="loading">
          <div>
            Resuming room…
            <button className="plain" onClick={leave}>
              Back to home
            </button>
          </div>
        </div>
      ) : (
        <>
          <Wood />
          {joining ? (
            <main className="join-wrap">
              <Join code={route.split('/')[2]?.toUpperCase() ?? ''} />
            </main>
          ) : (
            <main className={'desk' + (tv ? ' live' : '') + (showBoard ? '' : ' compact')}>
              <nav className="utility" aria-label="Table settings">
                {tv && (
                  <button onClick={controls.rules} title="How to play" aria-label="How to play">
                    <BookOpen />
                  </button>
                )}
                <button
                  aria-label={prefs.muted ? 'Unmute' : 'Mute'}
                  title={prefs.muted ? 'Unmute' : 'Mute'}
                  onClick={() => toggle('muted')}
                >
                  {prefs.muted ? <VolumeX /> : <Volume2 />}
                </button>
                <button aria-label="Settings" title="Settings" onClick={controls.settings}>
                  <Settings />
                </button>
              </nav>
              <div className="left">
                {room ? (
                  <GamePanel
                    reduced={prefs.reduced}
                    room={room}
                    exit={leave}
                    animation={animation}
                    skip={skip}
                    duration={duration}
                  />
                ) : (
                  <Title rules={controls.rules} publicCash={prefs.publicCash} />
                )}
                {!showBoard && (
                  <button className="peek" onClick={() => setExplore(true)}>
                    Explore 3D board
                  </button>
                )}
              </div>
              {showBoard && (
                <div className="playfield">
                  <div className="viewport">
                    <Suspense fallback={<div className="loading">Setting up the board…</div>}>
                      <Board
                        room={room}
                        target={active}
                        animation={animation}
                        now={now}
                        onSelect={select}
                        view={view}
                        duration={duration}
                        muted={prefs.muted}
                        reduced={prefs.reduced}
                        quality={prefs.economy ? 'low' : 'high'}
                      />
                    </Suspense>
                  </div>
                  {active && !animation && (
                    <Inspect
                      target={active}
                      seat={room?.seats.find((s) => s.plots.includes(active.plot))}
                      clear={target ? undefined : () => select(null)}
                    />
                  )}
                  <nav className="toolbar" aria-label="Camera">
                    {camera('out', 'Zoom out', <Minus />)}
                    {camera('in', 'Zoom in', <Plus />)}
                    <i />
                    {camera('overhead', 'Overhead view', <Scan />)}
                    {camera('reset', 'Reset camera', <RotateCcw />)}
                  </nav>
                </div>
              )}
            </main>
          )}
        </>
      )}
      {room?.report && report.visible && (
        <Modal title="Game report" close={report.close}>
          <Report room={room} />
        </Modal>
      )}
      {modal && (
        <Modal title={modal === 'rules' ? 'How to play' : 'Settings'} close={() => setModal(null)}>
          {modal === 'rules' ? (
            <Guide room={room} close={() => setModal(null)} />
          ) : (
            <>
              {(
                Object.entries({
                  muted: 'Mute sound',
                  vibration: 'Vibrate on my turn',
                  fast: 'Fast drilling',
                  reduced: 'Reduce motion',
                  economy: 'Lower graphics quality',
                  publicCash: 'Public cash in new games',
                }) as [keyof Prefs, string][]
              ).map(
                ([k, label]) =>
                  (k !== 'publicCash' || !room) && (
                    <button
                      key={k}
                      className="toggle"
                      role="switch"
                      aria-checked={prefs[k]}
                      onClick={() => toggle(k)}
                    >
                      {label}
                      <span>{prefs[k] && <Check size={15} />}</span>
                    </button>
                  ),
              )}
              <button className="plain" onClick={controls.rules}>
                <BookOpen size={18} />
                Rulebook
              </button>
              {room && (
                <button
                  className="plain"
                  onClick={() => {
                    setModal(null)
                    leave()
                  }}
                >
                  Back to home
                </button>
              )}
            </>
          )}
        </Modal>
      )}
      {error && (
        <button className="toast" role="alert" onClick={() => warn('')}>
          {error}
          <X size={16} />
        </button>
      )}
    </Motion.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
