import type { Action, Preview, Snapshot, Strike } from '@king/protocol'
export interface BoardReview {
  plots: number[]
  target: Preview
  route?: {
    from: number
    to: number
    amount: number
    planned?: boolean
    count?: number
    wells?: number
    rate?: number
    turn?: number
  }
}
export interface ScreenProps {
  review?: BoardReview
  reviewBoard?: (review?: BoardReview) => void
  in3D?: boolean
  vibration: boolean
  notices?: number
  reduced: boolean
  awaitingDraw: boolean
  room: Snapshot
  seatId: string | null
  connected: boolean
  send: (action: Action) => Promise<boolean>
  preview: (target: Preview) => void
  target: Preview
  exit: () => void
  animation: Strike | null
  duration: number
  now: () => number
  skip: () => void
  settings: () => void
  rules: () => void
}
export interface BoardProps {
  followBots?: boolean
  review?: BoardReview
  compact?: boolean
  viewScope?: string
  room: Snapshot | null
  target: Preview
  animation: Strike | null
  duration: number
  now: () => number
  reduced: boolean
  onSelect: (target: Preview) => void
  view: { mode: 'reset' | 'overhead' | 'in' | 'out'; key: number }
  quality: 'high' | 'low'
}
