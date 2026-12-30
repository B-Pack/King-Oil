import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test, expect } from '@playwright/test'
import { presetConfig, boardFor } from '../packages/config/src/index'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'

test('twelve-seat Tycoon shows a real Wildcat effect on the shared field and restores it on reload', async ({
  browser,
}, info) => {
  const path = info.outputPath('basin.sqlite')
  const store = new Store(path)
  const { actor, token, game } = store.access({
    type: 'solo',
    name: 'Mara',
    company: 'Summit Oil',
    colour: 'red',
    publicCash: false,
    bots: Array(11).fill('medium'),
    setup: {
      config: {
        ...presetConfig('tycoon'),
        teamSize: 3,
        teamGifts: true,
        portfolios: true,
        agreements: true,
        refineries: true,
        assistance: 'experienced',
      },
      seed: 'summit',
    },
  })
  store.close()
  const code = game.code
  // Reorder only this disposable save, keeping the complete real deck.
  const sequence = [
    'boom',
    'crash',
    'shortage',
    'moratorium',
    'rebate',
    'failure',
    'grant',
    'technology',
    'discovery',
    'inspection',
  ]
  sequence.forEach((id, index) => {
    const i = game.deck.findIndex((card) => card.event === id)
    expect(i).toBeGreaterThanOrEqual(0)
    ;[game.deck[index], game.deck[i]] = [game.deck[i], game.deck[index]]
  })
  game.turn = 1
  game.active = actor
  game.phase = 'draw'
  game.hold = null
  game.seats.forEach((s, i) => (s.plots = [1 + i * 4]))
  game.seats[1].plots.push(6)
  const map = boardFor(game)
  const to = map.edges.find((e) => e.a === 1 && e.b <= 18 && ![5, 6].includes(e.b))!.b
  const partner = game.seats.find((s) => s.plots.includes(to)) ?? game.seats[2]
  if (!partner.plots.includes(to)) partner.plots.push(to)
  game.pipes.push({ id: 'demo', from: 1, to })
  for (const plot of [1, to]) {
    game.strikes.push(
      ...map.sites
        .filter((s) => s.plot === plot)
        .slice(0, plot === 1 ? 4 : 2)
        .map((s) => ({
          siteId: s.id,
          seatId: plot === 1 ? actor : partner.id,
          at: 1,
          cost: 2000,
          outcome: 'shallow' as const,
        })),
    )
  }
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('No local port')
  const page = await browser.newPage({
    viewport: { width: 1360, height: 900 },
    reducedMotion: 'reduce',
    hasTouch: true,
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const capture = async (name: string) => {
    if (!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', timeout: 45000 })
  }
  try {
    await page.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
      code,
      seatId: actor,
      token,
    })
    await page.goto('http://127.0.0.1:' + address.port + '/#/room/' + code)
    await expect(page.locator('.viewport canvas')).toBeVisible()
    await page.getByLabel('Overhead view').click()
    await capture('basin-overhead')
    await page.getByTestId('draw').click()
    const card = page.getByTestId('wildcat-card').first()
    await expect(card).toContainText('Oil boom')
    await expect(card).toContainText('20%')
    await capture('wildcat-desktop')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload()
    await expect(card).toContainText('Oil boom')
    await capture('wildcat-phone')
    for (const id of sequence.slice(0, -1)) {
      await expect(card).toHaveAttribute('data-event', id)
      await expect(card).toContainText('Draw again')
      if (id === 'shortage' || id === 'moratorium') {
        const explanation = page.getByTestId('regional-draw')
        await expect(explanation).toContainText('Region 1 — plots 1–18')
        await expect(explanation).toContainText(
          id === 'shortage' ? '+25% production royalties' : 'Drilling suspended',
        )
        await expect(explanation).toContainText('Your first property, plot 1')
        await expect(explanation).toContainText('including competitors')
        await expect(explanation).toContainText('until every remaining player has had a turn')
        await capture(id + '-notice')
      }
      if (process.env.CAPTURE_DIR)
        await card.screenshot({ path: process.env.CAPTURE_DIR + '/' + id + '.png' })
      await page.getByTestId('continue').tap()
      await expect(page.getByTestId('regional-draw')).toHaveCount(0)
      await page.getByTestId('draw').tap()
    }
    await expect(card).toContainText('Pipeline inspection')
    await expect(card).not.toContainText('Draw again')
    await page.getByTestId('continue').tap()
    await expect(page.getByTestId('end')).toBeEnabled()
    await page.getByTestId('phone-properties').tap()
    await expect(page.getByTestId('suspended-1-05')).toBeVisible()
    await expect(page.getByTestId('suspended-1-01')).toHaveCount(0)
    await expect(page.getByTestId('suspended-19-01')).toHaveCount(0)
    await expect(page.locator('[data-region-plot="18"]').first()).toBeAttached()
    await expect(page.locator('[data-region-plot="19"]')).toHaveCount(0)
    const regions = page.getByRole('button', { name: /Region boundaries/ }).first()
    await regions.tap()
    await expect(page.locator('[data-region-mark="19"]').first()).toContainText('R2')
    await expect(page.getByTestId('board-effects').first()).toContainText('R1 No drilling · 12 turns left')
    await capture('suspension')
    await regions.tap()
    await expect(page.locator('[data-region-mark]')).toHaveCount(0)
    await page.getByTestId('phone-company').tap()
    await page.getByTestId('team-gift').scrollIntoViewIfNeeded()
    await capture('team-phone')
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByTestId('team-gift').tap()
    await expect(page.getByTestId('settlement').first()).toContainText('$500')
    await expect(page.getByText(/transferred \$500/).first()).toBeVisible()
    await page.getByTestId('continue').tap()
    await page.getByTestId('phone-pipelines').tap()
    await page
      .getByText(/Standard .*well/)
      .first()
      .tap()
    await page.getByLabel('Upfront fee in dollars').fill('1000')
    await capture('rate-phone')
    await page.getByTestId('send-rate').tap()
    await expect(page.getByText(/agreed at/).first()).toBeVisible()
    await page.getByTestId('continue').tap()
    await page.getByTestId('phone-pipelines').tap()
    await page.getByTestId('refine').scrollIntoViewIfNeeded()
    await capture('refinery-phone')
    await page.getByTestId('refine').tap()
    await expect(page.getByText(/built a refinery/).first()).toBeVisible()
    await page.getByTestId('continue').tap()
    await page.getByTestId('phone-properties').tap()
    await page.getByTestId('trade-buy').tap()
    await page.getByTestId('trade-plot').selectOption('0')
    await expect(page.getByTestId('offer')).toContainText('all 2 plots')
    await page.getByTestId('trade-price').fill('60000')
    await capture('portfolio-phone')
    await page.getByTestId('offer').tap()
    await expect(page.getByText(/bought the portfolio of plots 5, 6/).first()).toBeVisible()
    await page.getByTestId('continue').tap()
    await page.getByLabel('Settings', { exact: true }).first().tap()
    page.once('dialog', (dialog) => dialog.dismiss())
    await page.getByTestId('end-solo').tap()
    await expect(page.getByTestId('end')).toBeEnabled()
    await page.getByLabel('Settings', { exact: true }).first().tap()
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByTestId('end-solo').tap()
    await expect.poll(() => page.evaluate(() => localStorage.getItem('king-oil:seat'))).toBeNull()
    await expect(page).toHaveURL(/#\/$/)
    expect(errors).toEqual([])
  } finally {
    await page.close()
    await server.close()
  }
})

test('a phone can preview every scattered well on a twelve-seat plot without drilling', async ({
  browser,
}, info) => {
  const path = info.outputPath('scattered.sqlite')
  const store = new Store(path)
  const { game, actor, token } = store.access({
    type: 'solo',
    name: 'Mara',
    company: 'Summit Oil',
    colour: 'red',
    publicCash: false,
    bots: Array(11).fill('medium'),
    setup: {
      config: { ...presetConfig('tycoon'), mapShape: 'odd', assistance: 'experienced' },
      seed: 'summit',
    },
  })
  store.close()
  game.turn = 1
  game.active = actor
  // Same public parcel shape as the v0.9.0 plot 28 comparison.
  game.terrain = 242388659
  game.phase = 'drill'
  game.remaining = 1
  game.hold = null
  game.card = game.deck.find((c) => !c.event && c.max > 0)!
  game.seats.forEach((seat, i) => (seat.plots = seat.id === actor ? [28] : [i + 1]))
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), game.code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('No local port')
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    hasTouch: true,
    isMobile: true,
  })
  try {
    await page.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
      code: game.code,
      seatId: actor,
      token,
    })
    await page.goto('http://127.0.0.1:' + address.port + '/#/room/' + game.code)
    const sites = boardFor(game).sites.filter((s) => s.plot === 28)
    expect(sites).toHaveLength(10)
    for (const site of sites) {
      const target = page.getByTestId('site-' + site.id)
      await expect(target).toBeVisible()
      const radius = Number(await target.getAttribute('r'))
      expect(radius).toBeGreaterThanOrEqual(20)
      // Tap outside the old 18-unit circle but inside the new target.
      const box = (await target.boundingBox())!
      await page.touchscreen.tap(box.x + box.width * (0.5 + 19 / (2 * radius)), box.y + box.height / 2)
      await expect(page.locator('.ph-selection')).toContainText('Site ' + site.id)
    }
    await expect(page.getByTestId('drill')).toBeEnabled()
    if (process.env.CAPTURE_DIR) {
      mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
      await page.screenshot({ path: process.env.CAPTURE_DIR + '/scattered-phone.png' })
    }
    await page.reload()
    await expect(page.locator('[data-testid^="site-28-"]')).toHaveCount(sites.length)
  } finally {
    await page.close()
    await server.close()
  }
})
