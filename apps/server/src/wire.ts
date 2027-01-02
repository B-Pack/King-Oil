import { teamSignals } from './signals'
import { oilOdds } from './drilling'
import { viewer, type Session } from './store'
import { z } from 'zod'
import { fieldPlan, bidStep, setupSchema } from '@king/config'
import {
  auctionProduction,
  companyFinance,
  tableAdmin,
  canSkipTurn,
  computerContacts,
  host,
  type Game,
} from '@king/engine'
import { companyMarks, personalities, playerColours, type LedgerRow, type Snapshot } from '@king/protocol'

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{6}$/)
const plot = z.number().int().min(1).max(81)
const siteId = z.string().min(1).max(64)
const price = z.number().int().positive().max(10000000).multipleOf(bidStep)
const label = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const distinct = (ids: string[]) => new Set(ids).size === ids.length
const difficulty = z.enum(['easy', 'medium', 'hard'])
const personality = z.enum(personalities)
const speed = z.enum(['normal', 'fast'])
const player = {
  name: label.max(24),
  company: label.max(40).optional(),
  mark: z.enum(companyMarks).optional(),
  colour: z.enum(playerColours),
}
export const closeSave = z.strictObject({ code, seatId: z.uuid() })
export const access = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('passPlay'),
    setup: setupSchema.optional(),
    players: z.array(z.strictObject(player)).min(2).max(12),
    publicCash: z.boolean(),
    drilling: difficulty,
  }),
  z.strictObject({
    type: z.literal('create'),
    inviteOnly: z.literal(true).optional(),
    setup: setupSchema.optional(),
    publicCash: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('watch'),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z2-9]{8}$/),
  }),
  z.strictObject({ type: z.literal('recover'), code }),
  z.strictObject({
    type: z.literal('rematch'),
    code,
    token: z.string().regex(/^[\w-]{43}$/),
  }),
  z.strictObject({
    type: z.literal('resume'),
    code,
    token: z.string().regex(/^[\w-]{43}$/),
  }),
  z.strictObject({
    type: z.literal('join'),
    code,
    ...player,
  }),
  z
    .strictObject({
      type: z.literal('solo'),
      setup: setupSchema.optional(),
      ...player,
      publicCash: z.boolean(),
      bots: z.array(difficulty).min(1).max(11),
      personalities: z.array(personality).min(1).max(11).optional(),
      speed: speed.optional(),
      drilling: difficulty.optional(),
    })
    .refine((solo) => !solo.personalities || solo.personalities.length === solo.bots.length),
])

// Only phone and TV intents belong here. A deadline is a server event.
export const command = z.strictObject({
  id: z.string().regex(/^[\w.:-]{1,96}$/),
  revision: z.number().int().nonnegative(),
  action: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('configure'), setup: setupSchema, publicCash: z.boolean() }),
    z.strictObject({ type: z.literal('options'), drilling: difficulty, inactivity: z.boolean() }),
    z.strictObject({ type: z.literal('addBot'), difficulty, personality: personality.optional() }),
    z.strictObject({
      type: z.literal('setBot'),
      seatId: z.uuid(),
      difficulty,
      personality: personality.optional(),
    }),
    z.strictObject({ type: z.literal('botSpeed'), speed }),
    z.strictObject({ type: z.literal('ready'), ready: z.boolean() }),
    z.strictObject({ type: z.literal('skipTurn'), seatId: z.uuid() }),
    z.strictObject({ type: z.literal('remove'), seatId: z.uuid() }),
    z.strictObject({ type: z.literal('pause'), paused: z.boolean() }),
    z.strictObject({ type: z.literal('pauseTimer'), paused: z.boolean() }),
    z.strictObject({ type: z.literal('buy'), plot }),
    z.strictObject({ type: z.literal('drill'), siteId, fast: z.literal(true).optional() }),
    z.strictObject({ type: z.literal('declare'), count: z.number().int().min(1).max(4) }),
    z.strictObject({ type: z.literal('pipe'), from: plot, to: plot }),
    z.strictObject({ type: z.literal('fire'), sites: z.array(siteId).min(1).max(3).refine(distinct) }),
    z.strictObject({ type: z.literal('removePipes'), ids: z.array(siteId).min(1).max(243).refine(distinct) }),
    z.strictObject({
      type: z.literal('offer'),
      portfolio: z.literal(true).optional(),
      seller: z.uuid(),
      buyer: z.uuid(),
      plot,
      price,
    }),
    z.strictObject({ type: z.literal('counter'), portfolio: z.literal(true).optional(), price }),
    z.strictObject({ type: z.literal('bid'), amount: price }),
    z.strictObject({ type: z.literal('maxBid'), amount: price }),
    z.strictObject({ type: z.literal('borrow'), amount: price }),
    z.strictObject({
      type: z.literal('repay'),
      lender: z.union([z.literal('bank'), z.uuid()]),
      amount: price,
    }),
    z.strictObject({ type: z.literal('transfer'), recipient: z.uuid(), amount: price, loan: z.boolean() }),
    z.strictObject({ type: z.literal('loanReply'), lender: z.uuid(), accept: z.boolean() }),
    z.strictObject({ type: z.literal('withdrawLoan'), borrower: z.uuid() }),
    z.strictObject({ type: z.literal('buyBack'), plot }),
    z.strictObject({ type: z.literal('gift'), recipient: z.uuid(), amount: price }),
    z.strictObject({ type: z.literal('refine'), plot }),
    z.strictObject({ type: z.literal('proposeRate'), from: plot, to: plot, price }),
    z.strictObject({ type: z.literal('counterRate'), price }),
    z.strictObject({ type: z.literal('acceptRate') }),
    z.strictObject({ type: z.literal('freeSurvey'), plot }),
    z.strictObject({ type: z.literal('survey'), plot }),
    z.strictObject({
      type: z.enum([
        'skipBots',
        'takeSeat',
        'payFine',
        'start',
        'continue',
        'draw',
        'end',
        'acceptPortfolio',
        'accept',
        'cancelOffer',
        'bankrupt',
        'pay',
        'pass',
      ]),
    }),
  ]),
})
export const preview = z.strictObject({ plot, siteId: siteId.optional() }).nullable()

// Explicit projection. Never serialize the aggregate or merge auth/session objects.
export function snapshot(
  game: Game,
  { actor, watchCode }: Pick<Session, 'actor' | 'watchCode'>,
  connected: ReadonlySet<string>,
  ledger: LedgerRow[],
  viewers: number,
  includeOdds = true,
): Snapshot {
  const { code, revision, phase, paused, publicCash, bank, active, turn, offer } = game
  const party = offer && (actor === offer.seller || actor === offer.buyer)
  const controller = game.seats.some((s) => s.id === actor && !s.bot)
  // Only players use the extended turn log. Keep the animation feed small
  // on TVs and in the projections consumed by computer strategies.
  const activity = controller ? game.activity : game.activity?.filter((row) => row.turn >= game.turn - 5)
  const finished = phase === 'finished' && !game.hold
  return {
    // Keep the watch URL and session read-only. A separate invitation
    // may be displayed only while a new seat can be claimed.
    adminId: tableAdmin(game),
    canSkipTurn: canSkipTurn(game, actor) || undefined,
    inviteOnly: game.inviteOnly,
    rematchLobby: game.rematchLobby,
    joinCode:
      actor === viewer &&
      !game.inviteOnly &&
      !game.rematchLobby &&
      phase === 'lobby' &&
      !game.solo &&
      !game.passPlay &&
      game.seats.length < (game.config?.maxPlayers ?? 4)
        ? code
        : undefined,
    code: actor === viewer ? watchCode! : code,
    viewer: actor === viewer || undefined,
    viewers,
    watchCode: actor === host ? watchCode : undefined,
    canConfigure: (actor === host && phase === 'lobby' && !game.solo && !game.passPlay) || undefined,
    passPlay: game.passPlay,
    solo: game.solo,
    config: game.config,
    ...(phase === 'lobby' && game.config
      ? fieldPlan(game.config, Math.max(2, game.seats.length), game.lobbyTerrain)
      : { plotCount: game.plotCount, terrain: game.terrain }),
    round: game.round,
    turnInRound: game.turnInRound,
    roundSize: game.roundSize,
    planUntil: game.planUntil,
    planPausedAt: game.planPausedAt,
    waivedTurn: game.waivedTurn,
    giftTurn: game.giftTurn,
    loans: game.loans?.filter((l) => l.borrower === actor || l.lender === actor),
    loanOffers: game.loanOffers?.filter((l) => l.borrower === actor || l.lender === actor),
    recoveryRolls: game.recoveryRolls,
    endsAt: game.endsAt,
    modifiers: game.modifiers,
    teamSignals: teamSignals(game, actor),
    surveys: game.privateSurveys?.[actor],
    maxBid: game.maxBids?.[actor],
    drilling: game.drilling ?? 'hard',
    odds: includeOdds ? oilOdds(game) : undefined,
    inactivity: game.inactivity,
    idleDeadline: game.idleDeadline,
    idlePausedAt: game.idlePausedAt,
    timerPausedBy: game.timerPausedBy,
    salePending: game.salePending,
    skipping: game.skipping,
    lastSkip: controller && !game.skipping ? game.lastSkip : undefined,
    activity: activity?.map((row) => ({
      ...row,
      payments: row.payments.filter(
        (p) =>
          (p.category !== 'bankruptcy' && p.category !== 'bailout') ||
          publicCash ||
          p.from === actor ||
          p.to === actor,
      ),
    })),
    botSpeed: game.botSpeed,
    revision,
    phase,
    paused,
    publicCash,
    bank,
    active,
    turn,
    hold: game.hold,
    card: game.card,
    remaining: game.remaining,
    closed: game.closed,
    pipes: game.pipes,
    contracts: game.contracts,
    plants: game.plants,
    pipelineBills: game.pipelineBills,
    debt: game.debt,
    auction: game.auction,
    tradeNotice:
      offer && (actor === host || party)
        ? { from: offer.by, to: offer.by === offer.seller ? offer.buyer : offer.seller }
        : undefined,
    offer: party ? offer : null,
    computerContacts: computerContacts(game, actor, connected),
    offerInbox:
      game.config?.computerOffers && !game.passPlay && phase !== 'lobby' && controller
        ? {
            muted: game.mutedOffers?.includes(actor) ?? false,
            receipts: game.privateReceipts?.[actor] ?? [],
            prices: party && offer.replyBy !== undefined ? game.negotiationPrices : undefined,
          }
        : undefined,
    ledger,
    finance: controller && phase !== 'lobby' ? companyFinance(game, actor) : undefined,
    auctionProduction: auctionProduction(game),
    report: finished ? game.report : null,
    seats: game.seats.map(
      ({ id, name, company, mark, colour, ready, cash, plots, eliminated, unpaid, bot, personality }) => ({
        bot,
        personality,
        id,
        name,
        company,
        mark,
        colour,
        ready,
        plots,
        eliminated,
        unpaid,
        connected: !!bot || !!game.passPlay || connected.has(id),
        cash: publicCash || id === actor || finished ? cash : null,
      }),
    ),
    strikes: game.strikes.map(({ siteId, seatId, cost, outcome, at, capped }) => ({
      siteId,
      seatId,
      cost,
      outcome,
      at,
      capped,
    })),
    events: game.events.slice(-8),
  }
}
