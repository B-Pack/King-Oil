import { test, expect } from '@playwright/test'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'
import { presetConfig, sites } from '../packages/config/src/index'

test('a player can skip eleven opponents and review the full circuit and personal payments after reload', async ({
  browser,
}, info) => {
  const path = info.outputPath('catchup.sqlite')
  const store = new Store(path)
  const { game, actor, token } = store.access({
    type: 'solo',
    name: 'Clara',
    colour: 'red',
    company: 'Prairie Oil',
    publicCash: false,
    bots: Array(11).fill('medium'),
    setup: {
      config: { ...presetConfig('expanded'), properties: 18, assistance: 'experienced' },
      seed: 'catch-up',
    },
  })
  store.close()
  // A disposable save at the end of turn 1. Two real production bills land
  // at opposite ends of the circuit. Every subsequent action is played live.
  game.active = actor
  game.phase = 'end'
  game.turn = 1
  game.round = 1
  game.turnInRound = 1
  game.roundSize = 12
  game.roundRemaining = game.seats.slice(1).map((s) => s.id)
  game.hold = null
  game.deck = Array.from({ length: 12 }, () => ({ kind: 'depletion', max: 1, rate: 500, purchase: false }))
  game.activity = [
    {
      turn: 1,
      at: 1,
      revision: game.revision,
      seatId: actor,
      beginsTurn: true,
      kind: 'turn',
      text: 'Clara begins turn 1.',
      payments: [],
    },
  ]
  game.seats.forEach((s, i) => {
    s.plots = [i < 2 ? 2 - i : i + 1]
    if (i) {
      game.bank += s.cash - 22000
      s.cash = 22000
    }
  })
  for (const seat of game.seats.slice(0, 3)) {
    const plot = seat.plots[0]
    for (const s of sites.filter((s) => s.plot === plot).slice(0, plot === 1 ? 5 : 4))
      game.strikes.push({
        siteId: s.id,
        seatId: seat.id,
        outcome: 'shallow',
        cost: 2000,
        at: 1,
      })
  }
  game.pipes = [
    { id: 'receivable', from: 2, to: 1 },
    { id: 'payable', from: 3, to: 2 },
  ]
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), game.code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('Missing test port')
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const id = (s: string) => page.getByTestId(s)
  async function capture(name: string) {
    if (!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png' })
  }
  try {
    await page.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
      code: game.code,
      seatId: actor,
      token,
    })
    await page.goto('http://127.0.0.1:' + address.port + '/#/room/' + game.code)
    await id('end').tap()
    await id('skip-bots').tap()
    await expect(id('active-player')).toHaveAttribute('data-seat', actor, { timeout: 45000 })
    await expect(id('continue')).toBeEnabled()
    await page.reload()
    await expect(id('review-skip')).toContainText('11 companies')
    await capture('shortcut')
    await id('review-skip').tap()
    const range = page.getByLabel('Turns to review')
    await expect(range).toHaveValue('skipped')
    const list = page.getByRole('list', { name: 'Skipped moves in play order' })
    await expect(list.locator('li')).toHaveCount(11)
    await expect(list.locator('li').first()).toContainText('Turn 2')
    await expect(list.locator('li').last()).toContainText('Turn 12')
    await expect(id('recap')).toContainText('+$5,000')
    await expect(id('recap')).toContainText('Paid $0')
    await capture('skip-recap')
    await list
      .getByRole('button', { name: /Well 1-/ })
      .first()
      .tap()
    await expect(id('inspect')).toContainText('Plot 1')
    await expect(id('inspect')).toContainText('Site ')
    await expect(page.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await expect(page.getByLabel('Previous skipped move')).toBeDisabled()
    await page.getByLabel('Next skipped move').tap()
    await expect(id('inspect')).toContainText('Plot 3')
    await expect(page.locator('.ph-skip-step')).toContainText('2 of 11')
    await page.getByLabel('Previous skipped move').tap()
    await expect(id('inspect')).toContainText('Plot 1')
    if (process.env.CAPTURE_DIR) await page.waitForTimeout(1600)
    await capture('skip-well')
    await id('close-history').tap()
    await expect(id('continue')).toBeEnabled()
    await expect(id('review-skip')).toHaveCount(0)
    await id('turn-history').tap()
    await expect(range).toHaveValue('since')
    const log = id('activity-log')
    await expect(log).toContainText('Turns 2–13')
    await expect(log.locator('.ph-turn-log')).toHaveCount(12)
    await expect(log.locator('.ph-turn-log').last()).toContainText('Turn 2 · ' + game.seats[1].name)
    await expect(log.locator('.ph-turn-log')).toContainText(
      game.seats
        .slice(1)
        .reverse()
        .map((s) => s.name),
    )
    await expect(id('recap')).toContainText('Received $5,000')
    await expect(id('recap')).toContainText('Paid $4,000')
    await expect(id('recap')).toContainText('+$1,000')
    const counts = await id('recap').locator('dd').allTextContents()
    expect(Number(counts[0]) + Number(counts[1])).toBe(11)
    await expect(log.locator('.ph-highlights')).toHaveCount(11)
    await capture('history')
    await expect(id('history-map')).toContainText('11')
    await id('history-map').tap()
    await expect(page.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await expect(log).toContainText('11 changed plots outlined in gold')
    await page.waitForTimeout(1200)
    await capture('map-overview')
    const drilling = log.locator('.ph-turn-log').nth(1)
    await drilling.locator('summary').tap()
    await drilling.getByRole('button', { name: 'Locate plot 12', exact: true }).first().tap()
    await expect(id('inspect')).toContainText('Plot 12')
    await expect(id('inspect')).toContainText('Site ')
    await page.waitForTimeout(800)
    await capture('map-drill')
    await id('history-map').tap()
    await expect(id('inspect')).toHaveCount(0)
    await id('history-map').tap()
    await expect(page.locator('.viewport canvas')).toHaveCount(0)
    await log.evaluate((el) => el.scrollTo(0, 0))
    await page.getByRole('button', { name: 'My cash', exact: true }).tap()
    await expect(id('personal-payments').locator('li')).toHaveCount(2)
    await expect(id('personal-payments')).toContainText('Turn 2 · From ' + game.seats[1].name)
    await expect(id('personal-payments')).toContainText('Turn 13 · To ' + game.seats[2].name)
    await capture('payments')
    await range.selectOption('all')
    await page.getByRole('button', { name: 'Turn log', exact: true }).tap()
    await expect(log.locator('.ph-turn-log')).toHaveCount(13)
    await page.setViewportSize({ width: 360, height: 740 })
    await expect.poll(() => log.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await id('close-history').tap()
    await expect(id('continue')).toBeEnabled()
    await expect(id('cash')).toHaveText('$81,000')
    await id('continue').tap()
    await expect(id('draw')).toBeEnabled()
  } finally {
    await page.close()
    await server.close()
  }
})
