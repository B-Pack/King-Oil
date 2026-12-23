export type Colour = 'red' | 'blue' | 'yellow' | 'white'
export type Outcome = 'shallow' | 'medium' | 'deep' | 'dry'
export interface Seat {
  id: string
  name: string
  colour: Colour
  ready: boolean
  connected: boolean
  cash: number | null
  plot: number | null
}
export interface Strike {
  siteId: string
  seatId: string
  cost: number
  outcome: Outcome
  at: number
}
export interface Snapshot {
  code: string
  revision: number
  phase: 'lobby' | 'land' | 'drill' | 'finished'
  paused: boolean
  publicCash: boolean
  bank: number
  active: string | null
  seats: Seat[]
  strikes: Strike[]
  events: string[]
  turn: number
}
export type Action =
  | { type: 'ready'; ready: boolean }
  | { type: 'start' }
  | { type: 'pause'; paused: boolean }
  | { type: 'remove'; seatId: string }
  | { type: 'buy'; plot: number }
  | { type: 'drill'; siteId: string }
export type Command = { id: string; revision: number; action: Action }
export type Access =
  | { type: 'create'; publicCash: boolean }
  | { type: 'join'; code: string; name: string; colour: Colour }
  | { type: 'resume'; code: string; token: string }
export type Preview = { plot: number; siteId?: string } | null
export type Reply =
  | { ok: false; error: string; revision?: number }
  | { ok: true; revision: number; token?: string; seatId?: string; snapshot?: Snapshot }
export type Ack = (reply: Reply) => void
export interface ClientEvents {
  access: (request: Access, ack: Ack) => void
  command: (command: Command, ack: Ack) => void
  preview: (target: Preview) => void
  clock: (ack: (serverTime: number) => void) => void
}
export interface ServerEvents {
  snapshot: (snapshot: Snapshot) => void
  preview: (target: Preview) => void
  removed: () => void
}
