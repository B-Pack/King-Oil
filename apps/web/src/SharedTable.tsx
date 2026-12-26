import { useState } from 'react'
import { ArrowRight, BookOpen, House, Play, WifiOff } from 'lucide-react'
import { colours } from '@king/config'
import { GameOptions, useTableSetup } from './GameOptions'
import { inkOn } from './PlayerKey'
import { companyMarks, playerColours as pieces, type Difficulty, type Snapshot } from '@king/protocol'
import { DrawOrder } from './DrawOrder'
import { CompanyLogo } from './CompanyLogo'
import { DrillingLevel } from './Setup'
import { open, leave, send, useSession } from './session'
import './shared-table.css'

export function SharedTable() {
  const setup = useTableSetup()
  const capacity = setup?.config.maxPlayers ?? 4
  const [wanted, setCount] = useState(2)
  const count = Math.min(wanted, capacity)
  const [names, setNames] = useState(pieces.map(() => ''))
  const [drilling, setLevel] = useState<Difficulty>('hard')
  const busy = useSession((s) => s.busy)
  const players = pieces.slice(0, count).map((colour, i) => ({
    name: names[i].trim() || 'Player ' + (i + 1),
    colour,
    mark: companyMarks[i % companyMarks.length],
  }))
  const duplicate = new Set(players.map((p) => p.name.toLowerCase())).size !== count
  return (
    <form
      className="paper join solo-form shared-setup"
      onSubmit={(e) => {
        e.preventDefault()
        if (!duplicate) open({ type: 'passPlay', setup, players, drilling, publicCash: false })
      }}
    >
      <header>
        <span className="smallbrand">KING OIL</span>
        <a href="#/" aria-label="Back to home">
          <House size={20} />
        </a>
      </header>
      <h1>Pass &amp; play</h1>
      <p>
        Share one device. Pass it when a new player needs to act. Cash and trade offers stay covered between
        turns.
      </p>
      <GameOptions players={count} />
      <div className="opponent-count">
        <span>Players</span>
        {Array.from({ length: capacity - 1 }, (_, i) => i + 2).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === count}
            onClick={() => setCount(n)}
            disabled={busy}
          >
            {n}
          </button>
        ))}
      </div>
      {players.map(({ colour, mark }, i) => (
        <label className="shared-player" key={colour}>
          <span className="shared-piece" style={{ background: colours[colour], color: inkOn(colour) }}>
            <CompanyLogo mark={mark} size={23} />
          </span>
          <input
            aria-label={'Player ' + (i + 1) + ' name'}
            placeholder={'Player ' + (i + 1)}
            maxLength={24}
            autoComplete="off"
            value={names[i]}
            disabled={busy}
            onChange={(e) => setNames(names.map((s, j) => (i === j ? e.target.value : s)))}
          />
        </label>
      ))}
      {duplicate && <p role="alert">Choose a different name for each player.</p>}
      <DrillingLevel value={drilling} change={setLevel} disabled={busy} />
      <button className="cta" data-testid="start-shared" disabled={busy || duplicate}>
        <Play /> Draw for first pick
      </button>
      <p className="shared-note">Guest game · Resume on this device</p>
    </form>
  )
}

export function Handoff({ room, drawing }: { room: Snapshot; drawing: boolean }) {
  const { connected, busy } = useSession()
  const next = room.seats.find((s) => s.id === room.passPlay?.seat)!
  const opening = room.hold?.kind === 'drawOrder'
  const prompt = opening
    ? ''
    : room.auction?.bidder
      ? 'Your ' + (room.config?.auctionSeconds ?? 15) + ' seconds start when you’re ready'
      : room.hold
        ? 'Review the result'
        : room.phase === 'land'
          ? 'Choose your first property'
          : 'Open your controls'
  return (
    <main className="pass-screen">
      <section className="paper" data-testid="handoff" aria-live="polite">
        <div className="eyeline">★ KING OIL ★</div>
        {opening ? (
          <DrawOrder room={room} />
        ) : (
          <span
            className="shared-piece"
            style={{
              backgroundColor: colours[next.colour],
              color: inkOn(next.colour),
            }}
          >
            <CompanyLogo mark={next.mark ?? 'derrick'} size={44} />
          </span>
        )}
        {!drawing && (
          <>
            <div className="pass-label">Pass the device to</div>
            <h2>{next.name}</h2>
            {prompt && <p>{prompt}</p>}
            <button
              className="cta"
              data-testid="take-seat"
              disabled={!connected || busy}
              onClick={() => void send({ type: 'takeSeat' })}
            >
              {connected ? 'I’m ready' : 'Reconnecting…'} <ArrowRight />
            </button>
          </>
        )}
        <button className="plain" onClick={leave}>
          Save &amp; leave
        </button>
      </section>
    </main>
  )
}

export function Offline({ rules }: { rules: () => void }) {
  return (
    <main className="pass-screen">
      <section className="paper" data-testid="offline-home">
        <div className="eyeline">★ KING OIL ★</div>
        <WifiOff size={42} />
        <h2>You're offline</h2>
        <p>Reconnect to open a table or resume your game. Your last saved turn stays on the server.</p>
        <button className="cta" data-testid="offline-rules" onClick={rules}>
          <BookOpen /> Read the rulebook
        </button>
        <button className="plain" onClick={() => location.reload()}>
          Try again
        </button>
      </section>
    </main>
  )
}
