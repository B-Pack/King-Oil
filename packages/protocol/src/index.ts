export * from './expansion'
import type { playerColours, GameSetup, GameConfig, EventId, Modifier, Survey } from './expansion'
export type Colour = (typeof playerColours)[number]
export type Outcome = 'shallow' | 'medium' | 'deep' | 'dry'
export type Difficulty = 'easy' | 'medium' | 'hard'
export const personalities = ['classic', 'aggressive', 'conservative', 'strategic'] as const
export type Personality = (typeof personalities)[number]
export type BotSpeed = 'normal' | 'fast'
export const companyMarks = ['derrick', 'drop', 'star', 'sun', 'bolt', 'crown'] as const
export type CompanyMark = (typeof companyMarks)[number]
export interface Seat {
  mark?: CompanyMark
  bot?: Difficulty
  personality?: Personality
  id: string
  name: string
  colour: Colour
  ready: boolean
  connected: boolean
  cash: number | null
  plots: number[]
  eliminated: boolean
  unpaid: number
  company?: string
}
export interface Strike {
  siteId: string
  seatId: string
  cost: number
  outcome: Outcome
  at: number
  capped?: boolean
}
export type Phase =
  | 'lobby'
  | 'land'
  | 'draw'
  | 'declare'
  | 'drill'
  | 'purchase'
  | 'end'
  | 'fire'
  | 'removePipes'
  | 'fine'
  | 'debt'
  | 'auction'
  | 'finished'
export interface Card {
  kind: 'royalty' | 'depletion' | 'fire' | 'event'
  event?: EventId
  value?: number
  rate: number
  max: number
  purchase: boolean
}
export interface Pipe {
  id: string
  from: number
  to: number
}
export interface Hold {
  kind:
    | 'drawOrder'
    | 'land'
    | 'card'
    | 'drill'
    | 'fire'
    | 'payment'
    | 'pipe'
    | 'gift'
    | 'refinery'
    | 'agreement'
    | 'sale'
    | 'lot'
    | 'retire'
    | 'fee'
  at: number
  message: string
  plot?: number
  fromPlot?: number
  sites?: string[]
  freeSurvey?: boolean
}
export interface Auction {
  bidder?: string
  bankrupt?: string
  lots: number[]
  index: number
  leader: string | null
  bid: number
  passed: string[]
  deadline: number
  pausedAt: number | null
}
export interface OfferPrice {
  step: 'opening' | 'counter' | 'final'
  amount: number
}
export interface OfferReceipt {
  round: number
  turn: number
  computer: string
  kind: 'buy' | 'sell' | 'discount'
  plot: number
  routeTo?: number
  prices: OfferPrice[]
  result: 'agreed' | 'declined' | 'refused' | 'withdrawn' | 'expired'
}
export interface Offer {
  // Only computer-initiated negotiations have a separate reply window.
  replyBy?: number
  pausedAt?: number
  final?: boolean
  routeTo?: number
  plots?: number[]
  seller: string
  buyer: string
  plot: number
  price: number
  by: string
}
export interface Loan {
  borrower: string
  lender: string
  principal: number
}
export type FinanceAction =
  | { type: 'borrow'; amount: number }
  | { type: 'transfer'; recipient: string; amount: number; loan: boolean }
  | { type: 'loanReply'; lender: string; accept: boolean }
  | { type: 'withdrawLoan'; borrower: string }
  | { type: 'repay'; lender: string; amount: number }
  | { type: 'buyBack'; plot: number }

export type Category =
  | 'loan'
  | 'repayment'
  | 'interest'
  | 'bailout'
  | 'event'
  | 'gift'
  | 'contract'
  | 'refinery'
  | 'survey'
  | 'opening'
  | 'allocation'
  | 'return'
  | 'land'
  | 'drill'
  | 'pipeline'
  | 'payment'
  | 'royalty'
  | 'depletion'
  | 'trade'
  | 'auction'
  | 'inactivity'
  | 'bankruptcy'
  | 'fee'
export interface Debt {
  amount: number
  to: string
  category: Category
  plot: number | null
  fromPlot?: number
  count?: number
  rate?: number
  wells?: number
}
export interface LedgerRow {
  sequence: number
  turn: number
  revision: number
  category: Category
  counterparty: string | null
  plot: number | null
  fromPlot?: number
  count?: number
  rate?: number
  wells?: number
  amount: number
  balance: number
}
export interface Standing {
  seatId: string
  cash: number
  land: number
  plots: number
  wells: number
  pipes: number
  netPipes: number
  assets: number
  unpaid: number
  eliminated: boolean
}
// A finished game can be reconstructed from changes to the visible table.
// A null owner retires a lot. A pipes array replaces the previous routes.
export interface BoardChange {
  plants?: number[]
  owners?: [plot: number, owner: string | null][]
  strikes?: Pick<Strike, 'siteId' | 'outcome' | 'capped'>[]
  pipes?: Pipe[]
}
export interface Replay {
  plotCount?: number
  terrain?: number
  seats: Pick<Seat, 'id' | 'name' | 'colour'>[]
  history: (Pick<Frame, 'turn' | 'bank' | 'event' | 'board'> & {
    players: Pick<Standing, 'seatId' | 'cash' | 'eliminated'>[]
  })[]
}
export interface Frame {
  board?: BoardChange
  turn: number
  revision: number
  event: string
  bank: number
  players: Standing[]
  // Credit the driller even after a sale, fire or retirement.
  drills?: Pick<Strike, 'seatId' | 'outcome'>[]
}
export interface FinancialAward {
  id: 'oil' | 'cash' | 'pipeline' | 'roi' | 'dry' | 'fire' | 'comeback' | 'land'
  seatIds: string[]
  value: number
}
export interface CompanyFinance {
  worth: { turn: number; value: number }[]
  production: { turn: number; revision: number; plot: number; amount: number }[]
  incomplete?: boolean
}
export interface Report {
  awards?: FinancialAward[]
  timing?: { gameMs: number; turnMs: Record<string, number> }
  places?: Record<string, number>
  reason: 'bank' | 'solvent' | 'rounds' | 'minutes' | 'worth' | 'production'
  teams?: { members: string[]; worth: number; producing: number; place: number }[]
  winners: string[]
  history: Frame[]
}
export interface Activity {
  /** True on the first committed row of an ordinary turn, even if it starts with a bill. */
  beginsTurn?: true
  discovery?: Outcome
  /** Other public plots affected by this committed action. */
  relatedPlots?: number[]
  revision: number
  at: number
  turn: number
  seatId: string
  text: string
  kind: string
  plot?: number
  siteId?: string
  payments: {
    from: string
    to: string
    amount: number
    category: Category
    /** Settled pipeline bills only. Other postings can name private plots. */
    fromPlot?: number
    plot?: number
    count?: number
    rate?: number
    wells?: number
  }[]
}
export const signalKinds = [
  'Review this plot',
  'Interested in buying',
  'Planning a pipeline',
  'Saving cash',
] as const
export type SignalIntent = { kind: (typeof signalKinds)[number]; plot?: number }
export type TeamSignal = SignalIntent & { from: string; round: number }
export const soloSaveLimit = 3
export type SoloSave = 'saved' | 'full' | 'unlinked'
export interface Snapshot {
  adminId?: string
  canSkipTurn?: boolean
  teamSignals?: TeamSignal[]
  /** Only the acting computer receives its eligible recipients. */
  computerContacts?: string[]
  // Only the receiving player gets their own preferences and closed offers.
  offerInbox?: { muted: boolean; receipts: OfferReceipt[]; prices?: OfferPrice[] }
  loans?: Loan[]
  loanOffers?: Loan[]
  recoveryRolls?: Record<string, { round: number; roll: number }>
  config?: GameConfig
  plotCount?: number
  terrain?: number
  planUntil?: number
  planPausedAt?: number
  waivedTurn?: number
  giftTurn?: number
  round?: number
  turnInRound?: number
  roundSize?: number
  endsAt?: number
  modifiers?: Modifier[]
  surveys?: Survey[]
  maxBid?: number
  passPlay?: { seat: string; locked: boolean }
  viewer?: boolean
  viewers?: number
  watchCode?: string
  /** Player invitation shown on a watch TV only while seats are available. */
  joinCode?: string
  inviteOnly?: boolean
  rematchLobby?: boolean
  rematchOpen?: boolean
  canConfigure?: boolean
  drilling?: Difficulty
  odds?: number
  inactivity?: boolean
  idleDeadline?: number
  idlePausedAt?: number
  timerPausedBy?: string
  salePending?: boolean
  skipping?: boolean
  /** Bounds of the last computer run in the player's retained activity. */
  lastSkip?: { from: number; through: number; firstTurn: number; stoppedTurn: number }
  activity?: Activity[]
  solo?: boolean
  botSpeed?: BotSpeed
  code: string
  revision: number
  phase: Phase
  hold: Hold | null
  card: Card | null
  remaining: number
  closed: number[]
  contracts?: { from: number; to: number; count: number }[]
  plants?: number[]
  pipes: Pipe[]
  pipelineBills?: Debt[]
  debt: Debt | null
  auction: Auction | null
  // Host sees only the two names, never terms, plots or price.
  tradeNotice?: { from: string; to: string }
  offer: Offer | null
  ledger: LedgerRow[]
  /** Personal production receipts and turn-by-turn net worth. */
  finance?: CompanyFinance
  /** Production paid on the current auction lot across all owners. */
  auctionProduction?: number
  report: Report | null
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
  | FinanceAction
  | { type: 'maxBid'; amount: number }
  | { type: 'gift'; recipient: string; amount: number }
  | { type: 'refine'; plot: number }
  | { type: 'proposeRate'; from: number; to: number; price: number }
  | { type: 'counterRate'; price: number }
  | { type: 'acceptRate' }
  | { type: 'freeSurvey'; plot: number }
  | { type: 'survey'; plot: number }
  | { type: 'takeSeat' }
  | { type: 'payFine' }
  | { type: 'skipBots' }
  | { type: 'skipTurn'; seatId: string }
  | { type: 'configure'; setup: GameSetup; publicCash: boolean }
  | { type: 'options'; drilling: Difficulty; inactivity: boolean }
  | { type: 'addBot'; difficulty: Difficulty; personality?: Personality }
  | { type: 'setBot'; seatId: string; difficulty: Difficulty; personality?: Personality }
  | { type: 'botSpeed'; speed: BotSpeed }
  | { type: 'continue' }
  | { type: 'draw' }
  | { type: 'declare'; count: number }
  | { type: 'end' }
  | { type: 'pipe'; from: number; to: number }
  | { type: 'fire'; sites: string[] }
  | { type: 'removePipes'; ids: string[] }
  | { type: 'offer'; portfolio?: true; buyer: string; seller: string; plot: number; price: number }
  | { type: 'counter'; portfolio?: true; price: number }
  | { type: 'acceptPortfolio' | 'accept' | 'cancelOffer' | 'bankrupt' | 'pay' | 'pass' }
  | { type: 'bid'; amount: number }
  | { type: 'ready'; ready: boolean }
  | { type: 'start' }
  | { type: 'pause'; paused: boolean }
  | { type: 'pauseTimer'; paused: boolean }
  | { type: 'remove'; seatId: string }
  | { type: 'buy'; plot: number }
  | { type: 'drill'; siteId: string; fast?: true }
export type Command = { id: string; revision: number; action: Action }
export type Access =
  | {
      type: 'passPlay'
      setup?: GameSetup
      players: Pick<Seat, 'name' | 'colour' | 'mark' | 'company'>[]
      drilling: Difficulty
      publicCash: boolean
    }
  | {
      type: 'solo'
      setup?: GameSetup
      mark?: CompanyMark
      name: string
      colour: Colour
      company?: string
      publicCash: boolean
      bots: Difficulty[]
      personalities?: Personality[]
      speed?: BotSpeed
      drilling?: Difficulty
    }
  | { type: 'watch'; code: string }
  | { type: 'recover'; code: string }
  | { type: 'create'; inviteOnly?: true; setup?: GameSetup; publicCash: boolean }
  | { type: 'join'; mark?: CompanyMark; code: string; name: string; colour: Colour; company?: string }
  | { type: 'rematch'; code: string; token: string }
  | { type: 'resume'; code: string; token: string }
export type Preview = { plot: number; siteId?: string } | null
export type Reply =
  | { ok: false; error: string; revision?: number }
  | { ok: true; revision: number; token?: string; seatId?: string; snapshot?: Snapshot; soloSave?: SoloSave }
export type Ack = (reply: Reply) => void
export type RematchPass = Extract<Access, { type: 'rematch' }>
export type RematchStatus = { open: boolean; remainingMs: number }
export interface ClientEvents {
  rematchStatus: (pass: RematchPass, ack: (status: RematchStatus | null) => void) => void
  resumable: (request: Extract<Access, { type: 'resume' }>, ack: (active: boolean) => void) => void
  access: (request: Access, ack: Ack) => void
  signal: (code: string, round: number, intent: SignalIntent | null, ack: Ack) => void
  muteOffers: (code: string, muted: boolean, ack: Ack) => void
  closeSoloSave: (code: string, seatId: string, ack: Ack) => void
  endSolo: (code: string, ack: Ack) => void
  command: (command: Command, ack: Ack) => void
  preview: (target: Preview) => void
  clock: (ack: (serverTime: number) => void) => void
}
export interface ServerEvents {
  rematchPass: (pass: RematchPass) => void
  snapshot: (snapshot: Snapshot) => void
  preview: (target: Preview) => void
  soloEnded: (code: string) => void
  removed: () => void
  transferred: () => void
}
