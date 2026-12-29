export const playerColours = [
  'red',
  'blue',
  'yellow',
  'white',
  'green',
  'purple',
  'orange',
  'teal',
  'pink',
  'charcoal',
  'lime',
  'sky',
] as const
export const eventIds = [
  'boom',
  'grant',
  'technology',
  'discovery',
  'rebate',
  'shortage',
  'crash',
  'failure',
  'inspection',
  'moratorium',
] as const
export type EventId = (typeof eventIds)[number]
export type Assistance = 'beginner' | 'standard' | 'experienced' | 'custom'
export type Preset = 'classic' | 'expanded' | 'tycoon' | 'sandbox'
export type Victory = 'classic' | 'solvent' | 'rounds' | 'minutes' | 'worth' | 'production'
export interface GameConfig {
  version: 1
  preset: Preset
  maxPlayers: number
  density: 'crowded' | 'classic' | 'spacious' | 'frontier'
  properties: number | null
  mapShape: 'auto' | 'rectangular' | 'odd'
  economy: 'tight' | 'classic' | 'generous' | 'abundant' | 'custom'
  startingCash: number
  supply: number | null
  deck: 'original' | 'scaled' | 'custom'
  quantities: Record<string, number>
  purchasePercent: number
  reshuffle: 'empty' | 'each'
  expansion: boolean
  events: Partial<Record<EventId, { enabled: boolean; quantity: number; value: number }>>
  market: boolean
  computerOffers?: boolean
  offerSeconds?: number
  offerInterval?: number
  agreements?: boolean
  refineries?: boolean
  portfolios?: boolean
  surveys: boolean
  surveyPrice: number
  turnSeconds: number
  auctionSeconds: number
  finance?: boolean
  autoBid: boolean
  teamSize?: number
  teamGifts?: boolean
  planSeconds?: number
  planning: boolean
  victory: Victory
  target: number
  assistance: Assistance
  intro: boolean
  hints: boolean
  walkthroughs: boolean
}
export interface GameSetup {
  config: GameConfig
  seed?: string
}
export interface Modifier {
  id: EventId
  value: number
  through: number
  region?: number
  seatId?: string
}
export interface Survey {
  /** Only on the recipient's private report. Legacy reports lack provenance. */
  discoveryAt?: number
  price?: number
  plot: number
  message: string
}

// Private account library only. Never project saved seeds into a room.
export const accountPresetLimit = 24
export interface SavedSetup {
  name: string
  revision: string
  updated: number
  setup: GameSetup
}
