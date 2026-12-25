import { expect, it } from 'vitest'
import type { Command, Reply } from '@king/protocol'
import { retryPause, settlePause } from './pause'

const request: Command = { id: 'pause-one', action: { type: 'pause', paused: true }, revision: 5 }
const stale: Reply = { ok: false, revision: 6, error: 'The board changed. Try again.' }
const table = { code: 'ABCDEF', phase: 'draw' as const, revision: 6, paused: false }

it('keeps the same command ID when a fast computer gets ahead of a pause', () => {
  expect(retryPause(table.code, request, stale, table)).toEqual({ ...request, revision: 6 })
  expect(retryPause(table.code, request, stale, { ...table, revision: 7 })).toEqual({
    ...request,
    revision: 7,
  })
})

it('does not retry accepted, unconfirmed, ineligible or already satisfied pauses', () => {
  for (const reply of [
    { ok: true, revision: 6 },
    { ...stale, revision: 5 },
    { ...stale, revision: undefined },
  ] as const)
    expect(retryPause(table.code, request, reply, table)).toBeUndefined()
  for (const current of [
    null,
    { ...table, revision: 5 },
    { ...table, paused: true },
    { ...table, viewer: true },
    { ...table, phase: 'finished' },
    { ...table, phase: 'lobby' },
    { ...table, code: 'UVWXYZ' },
  ] as const)
    expect(retryPause(table.code, request, stale, current)).toBeUndefined()
})

it('does not rebase a human decision, spending, bid or unpause after a board change', () => {
  for (const action of [
    { type: 'continue' },
    { type: 'buy', plot: 1 },
    { type: 'bid', amount: 500 },
    { type: 'pause', paused: false },
  ] as const)
    expect(retryPause(table.code, { ...request, action }, stale, table)).toBeUndefined()
})

it('follows repeated confirmed computer advances without replaying a successful pause', async () => {
  let revision = 6
  const attempts: number[] = []
  const result = await settlePause(
    table.code,
    request,
    stale,
    () => ({ ...table, revision }),
    async (cmd) => {
      expect(cmd.id).toBe(request.id)
      attempts.push(cmd.revision)
      revision += 2
      return attempts.length < 3 ? { ...stale, revision } : { ok: true, revision }
    },
  )
  expect(result.ok).toBe(true)
  expect(attempts).toEqual([6, 8, 10])
})
it('caps attempts when a table keeps advancing on every request', async () => {
  let revision = 6
  const result = await settlePause(
    table.code,
    request,
    stale,
    () => ({ ...table, revision }),
    async () => ({ ...stale, revision: ++revision }),
  )
  expect(result.ok).toBe(false)
  expect(revision).toBe(12)
})
