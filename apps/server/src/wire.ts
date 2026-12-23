import { z } from 'zod'
import type { Game } from '@king/engine'
import type { Snapshot } from '@king/protocol'

const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z2-9]{6}$/)
const plot = z.number().int().min(1).max(18)
const siteId = z.string().min(1).max(64)
export const access = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), publicCash: z.boolean() }),
  z.strictObject({
    type: z.literal('resume'),
    code,
    token: z.string().regex(/^[\w-]{43}$/),
  }),
  z.strictObject({
    type: z.literal('join'),
    code,
    name: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .regex(/^[^\p{Cc}\p{Cf}]+$/u),
    colour: z.enum(['red', 'blue', 'yellow', 'white']),
  }),
])
export const command = z.strictObject({
  id: z.string().regex(/^[\w.:-]{1,96}$/),
  revision: z.number().int().nonnegative(),
  action: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('ready'), ready: z.boolean() }),
    z.strictObject({ type: z.literal('remove'), seatId: z.uuid() }),
    z.strictObject({ type: z.literal('start') }),
    z.strictObject({ type: z.literal('pause'), paused: z.boolean() }),
    z.strictObject({ type: z.literal('buy'), plot }),
    z.strictObject({ type: z.literal('drill'), siteId }),
  ]),
})
export const preview = z.strictObject({ plot, siteId: siteId.optional() }).nullable()

// Explicit projection. Never serialize the aggregate or merge auth/session objects.
export function snapshot(game: Game, actor: string, connected: ReadonlySet<string>): Snapshot {
  const { code, revision, phase, paused, publicCash, bank, active, turn } = game
  return {
    code,
    revision,
    phase,
    paused,
    publicCash,
    bank,
    active,
    turn,
    seats: game.seats.map(({ id, name, colour, ready, cash, plot }) => ({
      id,
      name,
      colour,
      ready,
      plot,
      connected: connected.has(id),
      cash: publicCash || id === actor ? cash : null,
    })),
    strikes: game.strikes.map(({ siteId, seatId, cost, outcome, at }) => ({
      siteId,
      seatId,
      cost,
      outcome,
      at,
    })),
    events: game.events.slice(-8),
  }
}
