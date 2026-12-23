import { test, expect } from 'vitest'
import { supply } from '../packages/config/src/index'
import { playthrough } from './playthrough'

test.each([
  [1, 2, false, 'solvent'],
  [1, 4, true, 'bank'],
  [4, 3, true, 'bank'],
  [3, 4, false, 'solvent'],
] as const)(
  'seed %i, %i players, expand %s ends by %s',
  (seed, n, expand, ending) => {
    const g = playthrough(n, expand, seed)
    const report = g.report!
    expect(report.reason).toBe(ending)
    expect(report.history.length).toBeGreaterThan(20)
    let prev = -1
    for (const step of report.history) {
      expect(step.revision).toBeGreaterThan(prev)
      prev = step.revision
      expect(step.bank + step.players.reduce((v, p) => v + p.cash, 0)).toBe(supply)
      expect(step.players.reduce((v, p) => v + p.netPipes, 0)).toBe(0)
      for (const p of step.players) expect(p.assets).toBe(p.land + p.wells * 4000 + p.pipes * 25000)
    }
    const final = report.history.at(-1)!
    expect(final.revision).toBe(g.revision)
    const solvent = final.players.filter((p) => !p.eliminated)
    if (ending === 'solvent') expect(solvent).toHaveLength(1)
    else expect(final.bank).toBe(0)
    const best = Math.max(...solvent.map((p) => p.cash + p.assets + p.unpaid))
    expect(report.winners).toEqual(
      solvent.filter((p) => p.cash + p.assets + p.unpaid === best).map((p) => p.seatId),
    )
  },
  30000,
)

test.each([
  [1, 'solvent'],
  [3, 'bank'],
] as const)(
  'seed %i, four companies with pipelines reach %s',
  (seed, reason) => {
    const g = playthrough(4, true, seed, true)
    expect(g.report!.reason).toBe(reason)
    expect(Object.values(g.netPipes).some((n) => n > 0)).toBe(true)
    for (const row of g.report!.history) {
      expect(row.players.reduce((total, p) => total + p.netPipes, 0)).toBe(0)
      expect(row.players.reduce((total, p) => total + p.cash, row.bank)).toBe(supply)
    }
  },
  30000,
)
