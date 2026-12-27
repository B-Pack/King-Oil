import { expect, it } from 'vitest'
import { presetConfig, validateSetup } from '@king/config'
import { teamSizes, teamTotals } from './extensions'

it('rejects obsolete flags and unsupported combinations in v1 configurations', () => {
  for (const options of [
    { teamGifts: true },
    { teamSize: 3, maxPlayers: 8 },
    { planSeconds: 30, planning: false },
    { planSeconds: 91, planning: true },
    { teamSize: 2, preset: 'expanded' },
  ])
    expect(() => validateSetup({ config: { ...presetConfig('sandbox'), ...options } })).toThrow()
  for (const id of ['teams', 'simultaneous']) {
    expect(() => validateSetup({ config: { ...presetConfig('sandbox'), [id]: true } })).toThrow()
  }
  expect(() => validateSetup({ config: { ...presetConfig('sandbox'), victory: 'teams' } })).toThrow()
})

it('supports all equal team sizes and computes independent settlement previews', () => {
  expect([4, 6, 8, 9, 10, 12].map(teamSizes)).toEqual([[2], [2, 3], [2, 4], [3], [2, 5], [2, 3, 4, 6]])
  expect(teamSizes(11)).toEqual([])
  const players = ['a', 'b', 'c', 'd'].map((seatId, i) => ({
    seatId,
    cash: 80000,
    land: 8000,
    plots: 1,
    wells: i,
    pipes: 0,
    netPipes: 0,
    assets: 8000 + i * 4000,
    unpaid: i * 100,
    eliminated: false,
  }))
  const before = structuredClone(players)
  expect(
    teamTotals(players, [
      ['a', 'b'],
      ['c', 'd'],
    ]),
  ).toEqual([
    { worth: 180100, producing: 1 },
    { worth: 196500, producing: 5 },
  ])
  expect(players).toEqual(before)
  expect(() =>
    teamTotals(players, [
      ['a', 'b'],
      ['b', 'd'],
    ]),
  ).toThrow()
  expect(() =>
    teamTotals(players, [
      ['a', 'b'],
      ['c', 'x'],
    ]),
  ).toThrow()
  expect(() => teamTotals(players, [['a', 'b', 'c'], ['d']])).toThrow()
})
