import { costPrompt, helpScope, preferences, standard } from './assistance'
import { rememberPass } from './rematch'
import { settlePause } from './pause'
import { accountToken } from './account'
import { create } from 'zustand'
import { io, type Socket } from 'socket.io-client'
import type {
  SoloSave,
  SignalIntent,
  Action,
  Access,
  Preview,
  Snapshot,
  ClientEvents,
  ServerEvents,
  Reply,
} from '@king/protocol'

const socket: Socket<ServerEvents, ClientEvents> = io(import.meta.env.VITE_SERVER_URL || location.origin, {
  autoConnect: false,
  auth: (done) => done({ account: accountToken() }),
  path: import.meta.env.VITE_SOCKET_PATH || '/socket.io/',
})
const savedKey = 'king-oil:seat'
type Session = { code: string; token: string; seatId: string | null }
export const saved = (): Session | null => JSON.parse(localStorage.getItem(savedKey) || 'null')
interface State {
  soloSave?: SoloSave
  room: Snapshot | null
  seatId: string | null
  target: Preview
  connected: boolean
  busy: boolean
  error: string
}
export const useSession = create<State>(() => ({
  room: null,
  seatId: null,
  target: null,
  connected: false,
  busy: false,
  error: '',
}))
const update = useSession.setState
const state = useSession.getState
let credential: Session | null = null
let watching: Extract<Access, { type: 'watch' }> | null = null
let offset = 0
export const now = () => Date.now() + offset
export const warn = (error: string) => update({ error })
export const preview = (target: Preview) => {
  if (!state().room?.viewer && state().connected && socket.connected) socket.volatile.emit('preview', target)
}

export function statusSocket(account?: string): Socket<ServerEvents, ClientEvents> {
  return io(import.meta.env.VITE_SERVER_URL || location.origin, {
    path: import.meta.env.VITE_SOCKET_PATH || '/socket.io/',
    auth: { account },
    forceNew: true,
    reconnection: false,
  })
}

// A room may finish while its player is on the home screen. This check
// neither joins the table nor advances it, even during a computer turn.
export async function resumable(session: Session) {
  const check = statusSocket()
  try {
    const valid = await check
      .timeout(4500)
      .emitWithAck('resumable', { type: 'resume', code: session.code, token: session.token })
    if (!valid && saved()?.token === session.token) localStorage.removeItem(savedKey)
    return valid
  } catch {
    return true
  } finally {
    check.disconnect()
  }
}
export function refreshLogin() {
  if (credential) socket.disconnect().connect()
}
function clearFinished(room: Snapshot) {
  if (room.phase === 'finished' && saved()?.code === room.code) localStorage.removeItem(savedKey)
}
export function leave() {
  credential = null
  watching = null
  pending = null
  socket.disconnect()
  update({ room: null, soloSave: undefined, seatId: null, connected: false, target: null, busy: false })
  location.hash = '/'
}

// The browser only submits intent. A snapshot is the sole authority on finances and turns.
async function authenticate(access: Access) {
  if (!socket.connected) return
  const id = socket.id
  const t0 = Date.now()
  socket.timeout(3000).emit('clock', (error, time) => {
    if (!error) offset = time - (t0 + Date.now()) / 2
  })
  try {
    const result = await socket.timeout(6500).emitWithAck('access', access)
    if (id !== socket.id) return
    if (!result.ok || !result.snapshot) {
      if (access.type === 'resume' || access.type === 'watch') leave()
      warn(result.ok ? 'Could not open this game.' : result.error)
      return
    }
    if (access.type === 'watch' && result.snapshot.viewer) {
      credential = null
      watching = access
      update({ room: result.snapshot, seatId: null, connected: true, error: '', target: null })
      location.hash = '/watch/' + access.code
      return
    }
    watching = null
    const token = result.token ?? (access.type === 'resume' ? access.token : undefined)
    if (!token) throw Error()
    const { code } = result.snapshot
    credential = { code, token, seatId: result.seatId ?? null }
    if (result.snapshot.phase === 'finished') clearFinished(result.snapshot)
    else {
      rememberPass(null)
      localStorage.setItem(savedKey, JSON.stringify(credential))
    }
    update({
      room: result.snapshot,
      seatId: credential.seatId,
      connected: true,
      soloSave: result.soloSave,
      error: result.soloSave === 'full' ? 'Solo saves are full. This game is still a guest game.' : '',
      target: null,
    })
    location.hash = '/room/' + code
  } catch {
    if (access.type === 'resume' && id === socket.id) {
      pending = access
      socket.disconnect().connect()
    } else if (socket.connected) warn('Could not open the room. Check your connection and try again.')
  } finally {
    update({ busy: false })
  }
}

let pending: Access | null = null
socket.on('connect', () => {
  const access =
    pending ??
    watching ??
    (credential ? ({ type: 'resume', code: credential.code, token: credential.token } as const) : null)
  pending = null
  if (access) void authenticate(access)
})
socket.on('connect_error', () => {
  if (pending?.type === 'resume') return // Socket.IO retries through a restart.
  if (pending) {
    pending = null
    socket.disconnect()
    update({ busy: false, error: 'Cannot reach the game server. Please try again.' })
  }
})
socket.on('disconnect', () => update({ connected: false, target: null, busy: false }))
socket.on('rematchPass', rememberPass)
socket.on('snapshot', (room) => {
  const last = state().room
  if (last?.code === room.code && room.revision >= last.revision) {
    clearFinished(room)
    update({ room, seatId: room.passPlay?.seat ?? state().seatId })
  }
})
socket.on('preview', (target) => update({ target }))
socket.on('transferred', () => {
  if (saved()?.token === credential?.token) localStorage.removeItem(savedKey)
  leave()
  warn('Your seat was moved to another device.')
})
socket.on('soloEnded', (code) => {
  if (state().room?.code !== code) return
  if (saved()?.code === code) localStorage.removeItem(savedKey)
  leave()
})
export async function signal(code: string, round: number, intent: SignalIntent | null) {
  if (!socket.connected || state().room?.code !== code) return 'Reconnect to send signals.'
  try {
    const reply = await socket.timeout(4000).emitWithAck('signal', code, round, intent)
    return reply.ok ? '' : reply.error
  } catch {
    return 'Could not confirm the signal. Check your connection.'
  }
}
export async function muteOffers(code: string, muted: boolean) {
  if (socket.connected && state().room?.code === code) {
    try {
      const result = await socket.timeout(4000).emitWithAck('muteOffers', code, muted)
      return result.ok ? '' : result.error
    } catch {
      return 'Could not confirm the change. Reconnect to check your setting.'
    }
  }
  return 'Reconnect to change computer offers.'
}

export async function closeSoloSave(account: string, code: string, seatId: string) {
  const check = statusSocket(account)
  try {
    const result = await check.timeout(5000).emitWithAck('closeSoloSave', code, seatId)
    if (!result.ok) return result.error
    const previous = saved()
    if (previous?.code === code && previous.seatId === seatId) {
      localStorage.removeItem(savedKey)
      window.dispatchEvent(new Event('king-oil:save-closed'))
    }
    return ''
  } catch {
    return 'Could not confirm closure. Reopen your account to check your saves.'
  } finally {
    check.disconnect()
  }
}

export async function endSolo() {
  const room = state().room
  if (!room?.solo || !socket.connected) return warn('Reconnect to your solo game first.')
  if (
    !window.confirm(
      'End this solo game permanently? Your save will be deleted. No win or loss will be recorded.',
    )
  )
    return
  try {
    const result = await socket.timeout(5000).emitWithAck('endSolo', room.code)
    if (!result.ok) warn(result.error)
  } catch {
    warn('Unable to confirm the game ended. Check your connection.')
  }
}
socket.on('removed', () => {
  if (watching) {
    leave()
    warn('This table has expired.')
    return
  }
  if (saved()?.token === credential?.token) localStorage.removeItem(savedKey)
  leave()
  warn('The host removed this seat.')
})
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (credential || watching) && !socket.connected)
    socket.connect()
})
export function open(access: Access) {
  if (state().busy) return
  update({ busy: true, error: '' })
  if (access.type === 'resume' && saved()?.code === access.code) credential = saved()
  // Recovery must use the current tab's latest signed-in identity.
  if (
    (access.type === 'recover' ||
      access.type === 'join' ||
      access.type === 'create' ||
      access.type === 'solo') &&
    socket.connected
  )
    socket.disconnect()
  if (socket.connected) void authenticate(access)
  else {
    pending = access
    socket.connect()
  }
}
export function rematch() {
  if (credential && credential.code === state().room?.code && state().room?.phase === 'finished') {
    open({ type: 'rematch', code: credential.code, token: credential.token })
  }
}
export function resume(session: Session) {
  open({ type: 'resume', code: session.code, token: session.token })
}
export async function send(action: Action) {
  const { room, connected, busy } = state()
  if (!room || room.viewer || !connected || busy) return false
  const seat = state().seatId
  if (seat && preferences(room.config ?? standard, helpScope(room, seat)).confirm) {
    const prompt = costPrompt(room, action, seat)
    if (prompt && !window.confirm(prompt)) return false
  }
  update({ busy: true, error: '' })
  // getRandomValues works over a plain LAN origin, unlike randomUUID.
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  const connection = socket.id
  const request = { action, id, revision: room.revision }
  try {
    let reply: Reply
    try {
      reply = await socket.timeout(4000).emitWithAck('command', request)
    } catch {
      if (!socket.connected || socket.id !== connection) return false
      reply = await socket.timeout(4000).emitWithAck('command', request)
    }
    if (!reply.ok && action.type === 'pause' && action.paused) {
      reply = await settlePause(
        room.code,
        request,
        reply,
        () => (socket.connected && socket.id === connection ? state().room : null),
        (retry) => socket.timeout(4000).emitWithAck('command', retry),
      )
    }
    if (!reply.ok) warn(reply.error)
    return reply.ok
  } catch {
    warn('Connection interrupted. Checking the latest turn…')
    socket.disconnect().connect()
    return false
  } finally {
    update({ busy: false })
  }
}
