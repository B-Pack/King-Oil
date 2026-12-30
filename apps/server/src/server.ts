import { signalTeam } from './signals'
import manifest from '../package.json' with { type: 'json' }
import { createServer } from 'node:http'
import type { Socket as NetworkSocket } from 'node:net'
import { networkInterfaces } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { Server, type Socket } from 'socket.io'
import { chooseBotAction, host, RuleError, validatePreview, type Game } from '@king/engine'
import type { Ack, ClientEvents, Preview, ServerEvents, Snapshot } from '@king/protocol'
import { nextDeadline, sharedDevice, Store, viewer, type Session } from './store'
import * as wire from './wire'
import { socketConfig } from './config'
import { computerDelay, nextComputer } from './computers'

type Client = Socket<ClientEvents, ServerEvents>
const web = fileURLToPath(new URL('../../web/dist/', import.meta.url))

function permit(limit: number, interval: number) {
  let count = 0
  let resets = Date.now() + interval
  return () => {
    if (Date.now() >= resets) {
      resets = Date.now() + interval
      count = 0
    }
    return ++count <= limit
  }
}

export function createGameServer(path: string, options = socketConfig({})) {
  const { production, origins, socketPath } = options
  if (resolve(path).startsWith(web)) throw new Error('Keep DATABASE_PATH outside the web build.')
  const store = new Store(path)
  const app = express()
  app.disable('x-powered-by')
  app.use((_, res, next) => {
    res.set('Referrer-Policy', 'no-referrer')
    res.set('X-Content-Type-Options', 'nosniff')
    next()
  })
  app.get('/version', (req, res) => {
    const origin = req.get('Origin')
    res.vary('Origin')
    if (origin && origins.includes(origin)) res.set('Access-Control-Allow-Origin', origin)
    res.set('Cache-Control', 'no-store').json({ version: manifest.version })
  })
  app.get('/health', (req, res) => {
    // A TV opened at localhost needs a LAN address to put in its QR code.
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
    const direct =
      ['127.0.0.1', '[::1]', 'localhost'].includes(req.hostname) &&
      !req.headers.forwarded &&
      !req.headers['x-forwarded-for']
    const lan =
      !production &&
      local &&
      direct &&
      Object.values(networkInterfaces())
        .flat()
        .find((ip) => ip?.family === 'IPv4' && !ip.internal)
    res.set('Cache-Control', 'no-store').json({
      ok: true,
      lanOrigin: lan ? `http://${lan.address}:${req.socket.localPort}` : undefined,
    })
  })
  store.accounts.mount(app, origins, production)
  app.use(express.static(web))
  const http = createServer(app)
  // Track upgrades too. A half-open browser connection can otherwise keep
  // http.close() pending long after the last committed game command.
  const connections = new Set<NetworkSocket>()
  http.on('connection', (socket) => {
    connections.add(socket)
    socket.once('close', () => connections.delete(socket))
  })
  const io = new Server<ClientEvents, ServerEvents>(http, {
    serveClient: false,
    maxHttpBufferSize: 16384,
    path: socketPath,
    cors: { origin: origins },
    allowRequest(req, done) {
      const { origin, host } = req.headers
      // Browsers omit Origin on a same-origin polling GET. Require both
      // browser fetch metadata and a configured host for that one case.
      // Never override an explicit Origin or relax the WebSocket check.
      const sameOriginPoll =
        origin === undefined &&
        req.method === 'GET' &&
        !req.headers.upgrade &&
        req.headers['sec-fetch-site'] === 'same-origin' &&
        origins.some((allowed) => new URL(allowed).host === host) &&
        new URLSearchParams(req.url?.split('?')[1]).get('transport') === 'polling'
      const local = !production && (!origin || origin === 'http://' + host || origin === 'https://' + host)
      done(null, local || sameOriginPoll || (!!origin && origins.includes(origin)))
    },
  })

  const sessions = new Map<Client, Session>()
  const offered = new WeakSet<Session>()
  const previews = new Map<string, { source: Client; target: Preview; timer: NodeJS.Timeout }>()
  let closing = false
  const computers = new Map<string, { revision: number; timer: NodeJS.Timeout }>()
  const deadlines = new Map<string, { deadline: number; timer: NodeJS.Timeout }>()
  const limits = new Map<string, () => boolean>()
  const sweep = setInterval(() => {
    limits.clear()
    try {
      const active = Array.from(sessions.values()).filter((s) => s.actor !== viewer)
      for (const code of new Set(active.map((s) => s.code))) store.touch(code)
      // A display left running cannot keep an abandoned game alive. Remove
      // its subscription before the player room code can be reused.
      for (const code of store.expire()) {
        for (const [client] of members(code)) {
          sessions.delete(client)
          client.emit('removed')
        }
      }
    } catch {
      console.error('Room cleanup failed.')
    }
  }, 60_000)
  sweep.unref()

  function members(code: string) {
    return [...sessions].filter(([, session]) => session.code === code)
  }

  // A screen counts toward the viewing audience, never toward ready seats,
  // room retention or the presence needed to keep computers acting.
  function presence(code: string) {
    const clients = members(code)
    const present = new Set<string>()
    let viewers = 0
    for (const [, { actor }] of clients) {
      if (actor === viewer) viewers++
      else present.add(actor)
    }
    return { clients, present, viewers }
  }

  function view(game: Game, session: Session, { present, viewers } = presence(game.code)) {
    // Between turns the device gets only public fields. Use the seat-specific
    // projection and ledger only after the handoff has been acknowledged.
    const shared = session.actor === sharedDevice && game.passPlay
    const actor = shared && !shared.locked ? shared.seat : session.actor
    const snapshot = wire.snapshot(
      game,
      { ...session, actor },
      present,
      store.ledger(game.code, actor),
      viewers,
    )
    if (game.phase === 'finished' && actor !== viewer && store.rematchOpen(game.code))
      snapshot.rematchOpen = true
    return snapshot
  }

  function publish(game: Game, audience = presence(game.code)) {
    let shared: Snapshot | undefined
    for (const [client, session] of audience.clients) {
      if (session.actor === viewer) {
        shared ??= view(game, session, audience)
        client.emit('snapshot', shared)
      } else {
        if (game.phase === 'finished' && !offered.has(session)) {
          offered.add(session)
          try {
            const pass = store.issueRematchPass(game, session.actor)
            if (pass) client.emit('rematchPass', pass)
          } catch {
            console.error('Could not prepare a rematch pass.')
          }
        }
        client.emit('snapshot', view(game, session, audience))
      }
    }
    scheduleComputer(game, audience.present)
  }

  function scheduleComputer(game: Game, present: ReadonlySet<string>) {
    const { code, revision } = game
    const actor = !closing && present.size ? nextComputer(game) : undefined
    const pending = computers.get(code)
    if (pending && actor && pending.revision === revision) return
    clearTimeout(pending?.timer)
    computers.delete(code)
    if (!actor) return

    const act = () => {
      if (closing || computers.get(code)?.timer !== timer) return
      computers.delete(code)
      const audience = presence(code)
      const online = audience.present
      if (!online.size) return
      try {
        checkDeadline(code)
        const current = store.read(code)
        if (revision !== current.revision || nextComputer(current) !== actor) {
          scheduleComputer(current, online)
          return
        }
        // Exactly the projection a connected phone for this seat would get.
        // The strategy gets no deck, underlying discs or other players' ledgers.
        const action = chooseBotAction(
          view(current, { code, actor }, audience),
          actor,
          store.computerRandom(code, revision),
        )
        if (!action) throw new Error('No computer decision available.')
        const result = store.command(
          { code, actor },
          {
            revision,
            id: 'computer-' + revision,
            action,
          },
          online,
        )
        schedule(code, nextDeadline(result.game))
        clearPreview(code)
        publish(result.game)
      } catch {
        // Re-read after a stale decision or transient database error. Never
        // advance on error or replay a decision against a different revision.
        console.error('Unable to commit a computer turn. Rechecking the table.')
        const retry = setTimeout(() => {
          if (closing || computers.get(code)?.timer !== retry) return
          computers.delete(code)
          try {
            scheduleComputer(store.read(code), presence(code).present)
          } catch {
            // An expired room has no further work.
          }
        }, 2000)
        computers.set(code, { revision, timer: retry.unref() })
      }
    }
    const timer = setTimeout(act, computerDelay(game, Date.now()))
    computers.set(code, { revision, timer: timer.unref() })
  }

  function clearPreview(code: string) {
    const current = previews.get(code)
    if (!current) return
    clearTimeout(current.timer)
    previews.delete(code)
    for (const [client] of members(code)) client.emit('preview', null)
  }

  function schedule(code: string, deadline?: number) {
    clearTimeout(deadlines.get(code)?.timer)
    deadlines.delete(code)
    if (deadline === undefined) return
    const timer = setTimeout(() => wake(code), Math.max(1, deadline - Date.now()))
    deadlines.set(code, { deadline, timer: timer.unref() })
  }

  function wake(code: string) {
    try {
      const { game, settled } = store.settleDeadline(code, presence(code).present)
      schedule(code, nextDeadline(game))
      if (settled) {
        clearPreview(code)
        publish(game)
      }
    } catch (error) {
      if (error instanceof RuleError) return schedule(code)
      console.error('Could not settle deadline. Retrying.')
      schedule(code, Date.now() + 1000)
    }
  }

  // A restart or a busy event loop must not give late bids an extra window.
  for (const code of store.timedRooms()) wake(code)
  function checkDeadline(code: string) {
    const pending = deadlines.get(code)
    if (pending && pending.deadline <= Date.now()) wake(code)
  }

  function detach(client: Client, replacing?: string) {
    const session = sessions.get(client)
    if (!session) return
    sessions.delete(client)
    if (previews.get(session.code)?.source === client) clearPreview(session.code)
    // Replacing a connection in the same room publishes once, after any
    // transfer has revoked every previously connected device.
    if (closing || session.code === replacing) return
    refreshPresence(session.code)
  }

  function refreshPresence(code: string) {
    try {
      publish(store.read(code))
    } catch (error) {
      if (!(error instanceof RuleError)) console.error('Could not refresh presence.')
    }
  }

  function reject(ack: Ack, error: unknown, revision?: number) {
    if (!(error instanceof RuleError)) console.error('Could not process a game request.')
    ack({
      ok: false,
      error: error instanceof RuleError ? error.message : 'Server unavailable. Try again.',
      revision,
    })
  }

  io.on('connection', (client) => {
    const messages = permit(80, 5000)
    const address = client.handshake.address
    client.on('clock', (ack) => {
      if (typeof ack === 'function' && messages()) ack(Date.now())
    })

    client.on('rematchStatus', (input, ack) => {
      if (typeof ack !== 'function' || !messages()) return
      const parsed = wire.access.safeParse(input)
      if (!parsed.success || parsed.data.type !== 'rematch') return ack(null)
      try {
        ack(store.rematchStatus(parsed.data))
      } catch (error) {
        if (error instanceof RuleError) return ack(null)
        console.error('Could not check a rematch pass.')
      }
    })
    client.on('resumable', (input, ack) => {
      if (typeof ack !== 'function' || !messages()) return
      const parsed = wire.access.safeParse(input)
      if (!parsed.success || parsed.data.type !== 'resume') return ack(false)
      try {
        ack(store.canResume(parsed.data))
      } catch {
        console.error('Could not check the saved seat.')
      }
    })
    client.on('access', (input, ack) => {
      if (typeof ack !== 'function') return
      const allowed = limits.get(address) ?? permit(60, 60_000)
      limits.set(address, allowed)
      if (!messages() || !allowed()) return ack({ ok: false, error: 'Too many requests. Wait a minute.' })
      const parsed = wire.access.safeParse(input)
      if (!parsed.success) return ack({ ok: false, error: 'Check the room code and player details.' })
      try {
        if (parsed.data.type === 'resume' || parsed.data.type === 'recover') checkDeadline(parsed.data.code)
        const login: unknown = client.handshake.auth?.account
        const { game, actor, token, watchCode, soloSave } = store.access(parsed.data, login)
        const player = actor !== host && actor !== viewer
        if (
          player &&
          !game.solo &&
          !game.passPlay &&
          typeof login === 'string' &&
          login.length <= 256 &&
          !game.report
        ) {
          try {
            store.accounts.link(login, game.code, actor)
          } catch {
            console.error('Could not link player history.')
          }
        }
        // Detaching a live results controller already refreshes its peers.
        // A return from home arrives on a fresh socket with nothing to detach.
        const prior = sessions.get(client)?.code
        detach(client, game.code)
        if (parsed.data.type === 'rematch' && prior !== parsed.data.code && members(parsed.data.code).length)
          refreshPresence(parsed.data.code)
        if (parsed.data.type === 'recover') {
          // Token rotation has committed. Evict all open tabs for the old
          // seat before publishing any more game data or handling commands.
          for (const [other, session] of members(game.code)) {
            if (session.actor !== actor) continue
            sessions.delete(other)
            other.emit('transferred')
            if (previews.get(game.code)?.source === other) clearPreview(game.code)
          }
        }
        const session = { code: game.code, actor, watchCode }
        sessions.set(client, session)
        const audience = presence(game.code)
        ack({
          ok: true,
          token,
          soloSave,
          revision: game.revision,
          seatId: game.passPlay?.seat ?? (player ? actor : undefined),
          snapshot: view(game, session, audience),
        })
        publish(game, audience)
        const preview = previews.get(game.code)
        if (preview) client.emit('preview', preview.target)
      } catch (error) {
        reject(ack, error)
      }
    })

    const signals = permit(12, 10_000)
    client.on('signal', (code, round, intent, ack) => {
      if (typeof ack !== 'function') return
      const session = sessions.get(client)
      if (!messages() || !session || session.code !== code || !signals())
        return ack({ ok: false, error: 'Wait a moment and try again.' })
      try {
        const game = store.signal(session, round, intent)
        const audience = presence(code)
        const team = signalTeam(game, session.actor)
        for (const [peer, seat] of audience.clients)
          if (signalTeam(game, seat.actor) === team) peer.emit('snapshot', view(game, seat, audience))
        ack({ ok: true, revision: game.revision })
      } catch (error) {
        reject(ack, error)
      }
    })

    client.on('muteOffers', (code, muted, ack) => {
      if (typeof ack !== 'function') return
      const session = sessions.get(client)
      if (!messages() || !session || session.code !== code || typeof muted !== 'boolean')
        return ack({ ok: false, error: 'Reconnect to change computer offers.' })
      try {
        const game = store.muteOffers(session, muted)
        const audience = presence(code)
        for (const [peer, seat] of audience.clients)
          if (seat.actor === session.actor) peer.emit('snapshot', view(game, seat, audience))
        ack({ ok: true, revision: game.revision })
      } catch (error) {
        reject(ack, error)
      }
    })

    function clearSolo(code: string) {
      clearTimeout(computers.get(code)?.timer)
      computers.delete(code)
      schedule(code)
      clearPreview(code)
      for (const [other] of members(code)) {
        sessions.delete(other)
        other.emit('soloEnded', code)
      }
    }

    client.on('closeSoloSave', (code, seatId, ack) => {
      if (typeof ack !== 'function' || !messages()) return
      const input = wire.closeSave.safeParse({ code, seatId })
      if (!input.success) return ack({ ok: false, error: 'Invalid solo save.' })
      try {
        const revision = store.endSolo(input.data.code, input.data.seatId, {
          login: client.handshake.auth?.account,
        })
        ack({ ok: true, revision })
        clearSolo(input.data.code)
      } catch (error) {
        reject(ack, error)
      }
    })

    client.on('endSolo', (code, ack) => {
      if (typeof ack !== 'function') return
      const session = sessions.get(client)
      if (!messages() || !session || session.code !== code)
        return ack({ ok: false, error: 'Reconnect to your solo game.' })
      try {
        const revision = store.endSolo(code, session.actor)
        ack({ ok: true, revision })
        clearSolo(code)
      } catch (error) {
        reject(ack, error)
      }
    })

    client.on('command', (input, ack) => {
      if (typeof ack !== 'function') return
      if (!messages()) return ack({ ok: false, error: 'Too many requests. Try again shortly.' })
      const session = sessions.get(client)
      if (!session) return ack({ ok: false, error: 'Reconnect to play.' })
      if (session.actor === viewer) return ack({ ok: false, error: 'This display is read-only.' })
      const parsed = wire.command.safeParse(input)
      if (!parsed.success) return ack({ ok: false, error: 'Invalid command.' })
      try {
        checkDeadline(session.code)
        const { game, revision, replay } = store.command(session, parsed.data, presence(session.code).present)
        if (!replay) {
          schedule(session.code, nextDeadline(game))
          const { action } = parsed.data
          if (action.type === 'remove') {
            for (const [other, participant] of members(session.code)) {
              if (participant.actor === action.seatId) {
                sessions.delete(other)
                other.emit('removed')
              }
            }
          }
          clearPreview(session.code)
          publish(game)
        }
        ack({ ok: true, revision })
      } catch (error) {
        // A stale browser needs a fresh view. If reading itself failed, send
        // only the error and let the client resume against the last commit.
        let game: Game | undefined
        try {
          game = store.read(session.code)
          client.emit('snapshot', view(game, session))
        } catch {
          return reject(ack, error)
        }
        reject(ack, error, game.revision)
      }
    })

    client.on('preview', (input) => {
      const session = sessions.get(client)
      if (!session || session.actor === viewer || !messages()) return
      const target = wire.preview.safeParse(input)
      if (!target.success) return
      const { code, actor } = session
      if (target.data === null) {
        if (previews.get(code)?.source === client) clearPreview(code)
        return
      }
      try {
        validatePreview(store.read(code), actor, target.data)
      } catch {
        return
      }
      clearTimeout(previews.get(code)?.timer)
      previews.set(code, {
        source: client,
        target: target.data,
        timer: setTimeout(() => clearPreview(code), 15_000),
      })
      for (const [other] of members(code)) other.emit('preview', target.data)
    })
    client.on('disconnect', () => detach(client))
  })

  return {
    http,
    async close() {
      closing = true
      clearInterval(sweep)
      for (const { timer } of computers.values()) clearTimeout(timer)
      computers.clear()
      for (const { timer } of previews.values()) clearTimeout(timer)
      for (const { timer } of deadlines.values()) clearTimeout(timer)
      const deadline = setTimeout(() => {
        for (const socket of connections) socket.destroy()
      }, 1000)
      try {
        await io.close()
      } finally {
        clearTimeout(deadline)
        for (const socket of connections) socket.destroy()
        store.close()
      }
    },
  }
}
