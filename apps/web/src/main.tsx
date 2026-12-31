import { Versions } from './Versions'
import { drillDuration } from '@king/config'
import { useReadability } from './Readability'
import { ViewScope, ViewSeat } from './board/viewMemory'
import { useExpansion, usePresetLibrary } from './useExpansion'
import type { HelpPage } from './Help'
import { useV5, usePlayTogether } from './useV5'
import { Handoff, Offline, SharedTable } from './SharedTable'
import { InstallApp, registerApp } from './InstallApp'
import { lazy, Suspense, useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Monitor,
  Info,
  UserRound,
  BookOpen,
  Check,
  Minus,
  Plus,
  RotateCcw,
  Scan,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import type { BoardProps, BoardReview, ScreenProps } from './contract'
import type { Preview } from '@king/protocol'
import {
  open,
  useSession,
  preview,
  send,
  refreshLogin,
  endSolo,
  leave,
  now,
  resume,
  saved,
  warn,
} from './session'
import { Inspect, GamePanel, Title } from './Panel'
import Account, { accountToken, post } from './account'
import { useSocialNotice } from './account/Social'
import { OfferPreference } from './OfferPreference'
import { AudioSettings, useLevels } from './AudioSettings'
import { useEffects } from './useEffects'
import { WatchEntry } from './Watch'
import { ActionRibbon } from './ActionRibbon'
import { PlayerSetup } from './Setup'
import { BoardSelection, type BoardPick } from './BoardSelection'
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
import './solo.css'

const Board = lazy(() => import('./board/Board'))
const Phone = lazy(() => import('./phone/Phone'))
const prefsKey = 'king-oil:preferences'
const defaults = {
  muted: false,
  vibration: true,
  fast: false,
  followBots: true,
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
      className={'sheet' + (title === 'Account & history' ? ' account-sheet' : '')}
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

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setMatches(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

function App() {
  const { room, seatId, connected, error, target, busy, soloSave } = useSession()
  const readability = useReadability(seatId)
  const viewScope = room
    ? ['king-oil:view', room.code, seatId ?? 'tv', room.plotCount ?? 18, room.terrain ?? 'flat'].join(':')
    : ''
  const [prefs, setPrefs] = useState<Prefs>(() => ({
    ...defaults,
    ...JSON.parse(localStorage.getItem(prefsKey) || '{}'),
  }))
  const [online, setOnline] = useState(
    () => navigator.onLine && !document.querySelector('meta[name="king-oil-offline"]'),
  )
  useEffect(() => {
    const change = () => setOnline(navigator.onLine)
    window.addEventListener('online', change)
    window.addEventListener('offline', change)
    return () => {
      window.removeEventListener('online', change)
      window.removeEventListener('offline', change)
    }
  }, [])
  const newer = useV5()
  const local = !import.meta.env.VITE_SERVER_URL
  const [login, setLogin] = useState(accountToken)
  // Pages and the game server release separately. The older API rejects
  // unknown fields, including company logos, even for an ordinary solo game.
  // Probe capabilities independently of the display versions in Settings.
  const [extended, setExtended] = useState(!import.meta.env.VITE_SERVER_URL)
  useEffect(() => {
    if (local || !online) return
    void post<{
      google: boolean
      steam: boolean
      passPlay?: boolean
      expansion?: boolean
      playTogether?: boolean
      accountPresets?: boolean
    }>('providers', {})
      .then((info) => {
        usePresetLibrary.setState(info.accountPresets === true, true)
        usePlayTogether.setState(info.playTogether === true, true)
        useV5.setState(info.passPlay === true, true)
        useExpansion.setState(info.expansion === true, true)
        if (typeof info.google === 'boolean' && typeof info.steam === 'boolean') setExtended(true)
      })
      .catch(() => {}) // A missing or unreachable provider route still permits classic play.
  }, [local, online])
  const notices = useSocialNotice(extended ? login : undefined)
  const [modal, setModal] = useState<'rules' | 'settings' | 'account' | 'friends' | null>(null)
  const [route, navigate] = useState(location.hash)
  const [selection, select] = useState<Preview>(null)
  const [view, move] = useState<BoardProps['view']>({ mode: 'reset', key: 0 })
  const [skipped, skipTo] = useState(0)
  const narrow = useMediaQuery('(max-width: 720px)')
  const onePane = useMediaQuery('(max-width: 880px), (max-aspect-ratio: 11/10)')
  const [explore, setExplore] = useState(false)
  const [boardOpen, setBoardOpen] = useState(false)
  const [reviewState, setReview] = useState<BoardReview & { scope: string }>()
  const review = reviewState?.scope === viewScope ? reviewState : undefined
  const reviewBoard = (value?: BoardReview) => setReview(value ? { ...value, scope: viewScope } : undefined)
  useEffect(() => setReview(undefined), [viewScope, room?.passPlay?.locked])
  const picker = useRef<BoardPick | null>(null)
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
  const fastBot = room?.botSpeed === 'fast' && last && room.seats.some((s) => s.id === last.seatId && s.bot)
  const duration = prefs.fast || fastBot ? drillDuration.fast : drillDuration.normal
  const mix = useLevels(!!room && !room.solo && !room.passPlay && !!(room.viewer || seatId))
  const soundtrack = useEffects(
    room,
    prefs.muted || (!!room && !connected),
    prefs.reduced,
    duration,
    skipped,
    mix.levels,
  )
  const animation =
    !room?.skipping && last && last.at !== skipped && !prefs.reduced && now() < last.at + duration
      ? last
      : null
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
      setExplore(false)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    const session = saved()
    if (!local && !online && !room) return
    if (!room && route === location.hash && route.startsWith('#/room/') && session?.code === route.slice(7))
      resume(session)
    const watching = route.match(/^#\/watch\/([A-Z2-9]{8})$/i)
    if (extended && !room && watching && route === location.hash)
      open({ type: 'watch', code: watching[1].toUpperCase() })
    if (room) {
      const expected = (room.viewer ? '#/watch/' : '#/room/') + room.code
      if (route !== expected && location.hash !== expected) leave()
    }
  }, [route, room?.code, extended, local, online])
  useEffect(() => {
    if (!error) return
    const id = setTimeout(() => warn(''), 5500)
    return () => clearTimeout(id)
  }, [error])
  useEffect(() => {
    select(null)
  }, [room?.revision])
  useEffect(() => {
    setBoardOpen(false)
  }, [room?.code])
  useEffect(() => {
    if (!boardOpen && !review) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (review) setReview(undefined)
        else setBoardOpen(false)
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [boardOpen, review])
  const toggle = (key: keyof Prefs) => {
    const value = { ...prefs, [key]: !prefs[key] }
    localStorage.setItem(prefsKey, JSON.stringify(value))
    setPrefs(value)
  }
  const [section, showSection] = useState<HelpPage>('book')
  useEffect(() => {
    const show = (e: Event) => {
      showSection((e as CustomEvent<HelpPage>).detail)
      setModal('rules')
    }
    window.addEventListener('king-guide', show)
    return () => window.removeEventListener('king-guide', show)
  }, [])
  const controls = {
    settings: () => setModal('settings'),
    rules: () => {
      showSection('book')
      setModal('rules')
    },
  }
  const skipTarget = room?.canSkipTurn && room.seats.find((s) => s.id === room.active)
  function preference(key: keyof Prefs, label: string) {
    return (
      <button className="toggle" role="switch" aria-checked={prefs[key]} onClick={() => toggle(key)}>
        {label}
        <span>{prefs[key] && <Check size={15} />}</span>
      </button>
    )
  }
  const savingSolo = room?.solo && room.phase !== 'finished' && soloSave === 'saved'
  const player = !!room && !!seatId
  const autoBoard = !!(room?.solo || room?.passPlay) && !onePane
  const onBoard = player && (!!review || boardOpen || autoBoard)
  const active = review ? review.target : player ? (selection ?? target) : (target ?? selection)
  const sharing = !room && newer && route === '#/pass'
  const configuring = sharing || (!room && route === '#/solo')
  const handoff = room?.passPlay?.locked
  useEffect(() => {
    if (handoff) setModal(null)
  }, [handoff])
  const watching = extended && !room && route.startsWith('#/watch')
  const joining = !room && route.startsWith('#/join')
  const resuming = !room && route.startsWith('#/room/') && saved()?.code === route.slice(7)
  const screen: ScreenProps | null = room
    ? {
        room,
        seatId,
        review,
        reviewBoard,
        in3D: (boardOpen || !!review) && !autoBoard,
        awaitingDraw,
        vibration: prefs.vibration,
        notices,
        reduced: prefs.reduced,
        connected,
        send: (action) =>
          send(action.type === 'drill' && (prefs.fast || prefs.reduced) ? { ...action, fast: true } : action),
        preview: player
          ? (picked) => {
              select(null)
              preview(picked)
            }
          : preview,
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
  const showBoard = player ? onBoard : tv || !narrow || explore
  const controller = screen && seatId && (
    <Suspense fallback={<div className="loading">Connecting to the table…</div>}>
      <Phone
        key={seatId}
        {...screen}
        boardToggle={
          !autoBoard
            ? () => {
                setBoardOpen(!onBoard)
                setReview(undefined)
              }
            : undefined
        }
      />
    </Suspense>
  )
  const desk = player
    ? !onBoard || onePane
      ? 'solo single-pane' + (onBoard ? ' mobile-board' : '')
      : 'solo split'
    : tv
      ? 'live'
      : configuring
        ? 'configuring'
        : ''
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
      {!room && !local && !online ? (
        <>
          <Wood />
          <Offline rules={controls.rules} />
        </>
      ) : room && handoff ? (
        <>
          <Wood />
          <Handoff room={room} drawing={awaitingDraw} />
        </>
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
        <ViewSeat.Provider value={seatId}>
          {(!player || showBoard) && <Wood />}
          {watching ? (
            <main className="join-wrap">
              <WatchEntry />
            </main>
          ) : joining ? (
            <main className="join-wrap">
              <PlayerSetup extended={extended} mode="join" code={route.split('/')[2]?.toUpperCase() ?? ''} />
            </main>
          ) : (
            <div className={'desk ' + desk} role={player ? undefined : 'main'}>
              {!player && (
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
              )}
              {player ? (
                <div className="solo-controller">
                  <ViewScope.Provider value={viewScope}>
                    <BoardSelection.Provider value={picker}>{controller}</BoardSelection.Provider>
                  </ViewScope.Provider>
                </div>
              ) : (
                <div className="left">
                  {room ? (
                    <GamePanel
                      reduced={prefs.reduced}
                      room={room}
                      account={() => setModal('friends')}
                      exit={leave}
                      animation={animation}
                      skip={skip}
                      duration={duration}
                    />
                  ) : sharing ? (
                    <SharedTable />
                  ) : configuring ? (
                    <PlayerSetup
                      account={() => setModal('account')}
                      extended={extended}
                      mode="solo"
                      publicCash={prefs.publicCash}
                    />
                  ) : (
                    <Title
                      extended={extended}
                      notices={notices}
                      account={() => setModal('account')}
                      rules={controls.rules}
                      publicCash={prefs.publicCash}
                    />
                  )}
                  {!showBoard && !configuring && (
                    <button className="peek" onClick={() => setExplore(true)}>
                      Explore 3D board
                    </button>
                  )}
                </div>
              )}
              {showBoard && (
                <div className="playfield">
                  {room && !review && <ActionRibbon room={room} reduced={prefs.reduced} />}
                  <div className="viewport">
                    <Suspense fallback={<div className="loading">Setting up the board…</div>}>
                      <Board
                        review={review}
                        compact={onePane}
                        followBots={prefs.followBots}
                        viewScope={review ? undefined : viewScope}
                        room={room}
                        target={active}
                        animation={review ? null : animation}
                        now={now}
                        onSelect={(picked) =>
                          review
                            ? reviewBoard({ ...review, target: picked })
                            : select(picked && picker.current?.(picked) ? null : picked)
                        }
                        view={view}
                        duration={duration}
                        reduced={prefs.reduced}
                        quality={prefs.economy ? 'low' : 'high'}
                      />
                    </Suspense>
                  </div>
                  {active && (review || !animation) && (review || !player || !onePane || selection) && (
                    <Inspect
                      target={active}
                      seat={room?.seats.find((s) => s.plots.includes(active.plot))}
                      clear={
                        review
                          ? () => reviewBoard({ ...review, target: null })
                          : active === selection
                            ? () => select(null)
                            : undefined
                      }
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
            </div>
          )}
        </ViewSeat.Provider>
      )}
      {room?.report && report.visible && (
        <Modal title="Game report" close={report.close}>
          <Report room={room} />
        </Modal>
      )}
      {modal && !handoff && (
        <Modal
          title={
            modal === 'rules'
              ? 'How to play'
              : modal === 'account' || modal === 'friends'
                ? 'Account & history'
                : 'Settings'
          }
          close={() => setModal(null)}
        >
          {modal === 'account' || modal === 'friends' ? (
            <Account
              extended={extended}
              friends={modal === 'friends'}
              close={() => setModal(null)}
              onChange={() => {
                setLogin(accountToken())
                refreshLogin()
              }}
            />
          ) : modal === 'rules' ? (
            <Guide initial={section} room={room} close={() => setModal(null)} />
          ) : (
            <>
              {skipTarget && (
                <section className="save-panel" data-testid="admin-controls">
                  <strong>Table admin · No turn timer</strong>
                  <p>
                    Skip the rest of {skipTarget.name}’s turn if play is stuck. No inactivity fine applies.
                  </p>
                  <button
                    className="cta outline"
                    data-testid="skip-turn"
                    disabled={!connected || busy}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          'Skip the rest of ' +
                            skipTarget.name +
                            '’s turn? Pending trades will be cancelled. Required bills and fire losses still apply and unpaid bills can cause bankruptcy.',
                        )
                      )
                        return
                      if (await send({ type: 'skipTurn', seatId: skipTarget.id })) setModal(null)
                    }}
                  >
                    Skip {skipTarget.name}’s turn
                  </button>
                </section>
              )}
              {room?.solo && room.phase !== 'finished' && (
                <section className="save-panel">
                  <strong>{savingSolo ? 'Saved to your account' : 'Solo game'}</strong>
                  <p>
                    {savingSolo
                      ? 'Resume from Account & history on any device.'
                      : soloSave === 'full'
                        ? 'No free slots. This game is still a guest game.'
                        : soloSave === 'unlinked'
                          ? 'This game is not linked to this account.'
                          : 'Sign in to save this game to your account if a slot is free.'}
                  </p>
                  {savingSolo && (
                    <button
                      className="cta outline"
                      data-testid="save-exit"
                      disabled={busy || !connected}
                      onClick={async () => {
                        if (!room.paused && !(await send({ type: 'pause', paused: true }))) return
                        setModal(null)
                        leave()
                      }}
                    >
                      Save &amp; exit
                    </button>
                  )}
                </section>
              )}
              <details className="settings-group" open>
                <summary>
                  <Volume2 size={19} /> Audio
                </summary>
                <AudioSettings {...mix} muted={prefs.muted} soundtrack={soundtrack} />
                {preference('muted', 'Mute sound')}
              </details>
              <details className="settings-group" open={!!room?.offerInbox}>
                <summary>
                  <Settings size={19} /> Gameplay
                </summary>
                {preference('vibration', 'Vibrate on my turn')}
                {preference('fast', 'Fast drilling')}
                {preference('followBots', 'Follow computer moves in 3D')}
                {!room && preference('publicCash', 'Public cash in new games')}
                {room?.offerInbox && room.phase !== 'finished' && room.seats.some((s) => s.bot) && (
                  <OfferPreference
                    key={room.code}
                    room={room}
                    muted={room.offerInbox.muted}
                    connected={connected}
                  />
                )}
              </details>
              <details className="settings-group">
                <summary>
                  <Monitor size={19} /> Display &amp; accessibility
                </summary>
                {readability}
                {preference('reduced', 'Reduce motion')}
                {preference('economy', 'Lower graphics quality')}
              </details>
              <details className="settings-group" open>
                <summary>
                  <Info size={19} /> About King Oil
                </summary>
                <Versions />
                <InstallApp />
              </details>
              {!room?.passPlay && (
                <button className="plain" data-testid="account-open" onClick={() => setModal('account')}>
                  <UserRound size={18} />
                  Account &amp; history {notices > 0 && <span className="new-social">{notices}</span>}
                </button>
              )}
              <button className="plain" onClick={controls.rules}>
                <BookOpen size={18} />
                Rulebook
              </button>
              {room && (!savingSolo || !connected) && (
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
              {room?.solo && room.phase !== 'finished' && (
                <button
                  className="plain"
                  data-testid="end-solo"
                  disabled={!connected}
                  onClick={() => {
                    setModal(null)
                    void endSolo()
                  }}
                >
                  End solo game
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
registerApp()
createRoot(document.getElementById('root')!).render(<App />)
