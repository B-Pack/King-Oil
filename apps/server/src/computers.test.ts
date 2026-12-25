import { expect, it } from 'vitest'
import { openRoom } from '@king/engine'
import type { Hold } from '@king/protocol'
import { computerDelay } from './computers'

const now = 10_000
const reveal = (kind: Hold['kind']) => ({ kind, at: now, message: 'Test result' })

it('spaces normal actions and result confirmations by three seconds, including older saves', () => {
  const { game } = openRoom('ABCDEF', false)
  expect(computerDelay(game, now)).toBe(3000)
  game.botSpeed = 'normal'
  for (const kind of ['land', 'card', 'fire', 'payment', 'pipe', 'sale', 'lot', 'retire', 'fee'] as const) {
    game.hold = reveal(kind)
    expect(computerDelay(game, now)).toBe(3000)
    expect(computerDelay(game, now + 5000)).toBe(3000)
  }
})

it('lets long animations finish and preserves the Fast and Skip controls', () => {
  const { game } = openRoom('ABCDEF', false)
  game.hold = reveal('drawOrder')
  expect(computerDelay(game, now)).toBe(3500)
  game.hold = reveal('drill')
  expect(computerDelay(game, now)).toBe(5800)
  expect(computerDelay(game, now + 5000)).toBe(3000)
  game.botSpeed = 'fast'
  expect(computerDelay(game, now)).toBe(2300)
  game.hold = reveal('card')
  expect(computerDelay(game, now)).toBe(1050)
  game.hold = null
  expect(computerDelay(game, now)).toBe(270)
  game.skipping = true
  expect(computerDelay(game, now)).toBe(35)
})

it('keeps auction and trade decisions at the chosen pace even during catch-up', () => {
  const { game } = openRoom('ABCDEF', false)
  game.skipping = true
  game.offer = { seller: 'a', buyer: 'b', by: 'a', plot: 1, price: 500 }
  expect(computerDelay(game, now)).toBe(3000)
  game.offer = null
  game.auction = {
    lots: [1],
    index: 0,
    bid: 0,
    passed: [],
    leader: null,
    deadline: now + 15000,
    pausedAt: null,
  }
  expect(computerDelay(game, now)).toBe(3000)
  game.botSpeed = 'fast'
  expect(computerDelay(game, now)).toBe(500)
})
