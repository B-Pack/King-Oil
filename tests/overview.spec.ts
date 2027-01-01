import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'
import { Store } from '../apps/server/src/store'
import { presetConfig } from '../packages/config/src/index'
import { playerColours, type Activity } from '../packages/protocol/src/index'

test('field overview finds holdings on a full table and yields to the next player', async ({
  browser,
}, info) => {
  const path = info.outputPath('overview.sqlite')
  const store = new Store(path)
  const config = { ...presetConfig('tycoon'), properties: 81, assistance: 'experienced' as const }
  const {
    game: { code },
    watchCode,
  } = store.access({ type: 'create', publicCash: false, setup: { config } })
  const names = ['Ada', 'Beau', 'Cy', 'Dan', 'Eve', 'Flo', 'Gabe', 'Hal', 'Ivy', 'Jon', 'Kay', 'Lou']
  const players = playerColours.map((colour, i) =>
    store.access({ type: 'join', code, name: names[i], colour }),
  )
  const game = store.read(code)
  store.close()
  game.active = players[0].actor
  game.phase = 'drill'
  game.remaining = 4
  game.card = { kind: 'royalty', max: 4, rate: 3000, purchase: false }
  game.turn = 24
  game.plotCount = 81
  game.terrain = 47
  game.seats.forEach((s, i) => {
    s.plots = [i + 1, 25 + i, 46 + i]
  })
  game.seats[1].plots.push(81)
  game.seats[1].company = 'Prairie Oil'
  game.strikes.push({ seatId: players[1].actor, siteId: '81-01', at: 1, outcome: 'shallow', cost: 2000 })
  game.closed = [80]
  const entry = (
    turn: number,
    revision: number,
    who: number,
    kind: string,
    text: string,
    changes: Partial<Activity> = {},
  ): Activity => ({
    at: 1,
    turn,
    revision,
    seatId: players[who].actor,
    kind,
    text,
    payments: [],
    ...changes,
  })
  game.activity = [
    entry(13, 4, 1, 'land', 'Beau bought plot 26.', { plot: 26, beginsTurn: true }),
    entry(19, 5, 7, 'land', 'Hal bought plot 32.', { plot: 32 }),
    entry(22, 6, 0, 'pipe', 'Ada built a pipeline from plot 1 to plot 2.', { plot: 1, relatedPlots: [2] }),
    entry(23, 7, 1, 'drill', 'Beau found shallow oil at site 81-01.', {
      siteId: '81-01',
      plot: 81,
      discovery: 'shallow',
    }),
    entry(24, 8, 0, 'turn', 'Ada starts a turn.', { beginsTurn: true }),
  ]
  const db = new DatabaseSync(path)
  db.prepare('update rooms set snapshot=? where code=?').run(JSON.stringify(game), code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const addr = server.http.address()
  if (!addr || typeof addr === 'string') throw Error('Missing port')
  const pages = await Promise.all(
    players.slice(0, 2).map(() =>
      browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce',
      }),
    ),
  )
  const [ada, phone] = pages
  const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })
  const panel = phone.getByRole('dialog', { name: 'Field overview' })
  const open = phone.getByRole('button', { name: 'Overview', exact: true })
  async function capture(name: string) {
    if (!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
    await phone.evaluate(() => document.fonts.ready)
    await phone.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', timeout: 45000 })
  }
  try {
    for (const [i, page] of pages.entries()) {
      await page.addInitScript((s) => localStorage.setItem('king-oil:seat', JSON.stringify(s)), {
        code,
        seatId: players[i].actor,
        token: players[i].token,
      })
      await page.goto('http://127.0.0.1:' + addr.port + '/#/room/' + code)
    }
    await phone.getByTestId('phone-properties').tap()
    await open.tap()
    await expect(panel.locator('[data-parcel]')).toHaveCount(81)
    await panel.locator('[data-parcel="81"] polygon').tap()
    await expect(panel.getByRole('combobox', { name: 'Inspect plot' })).toHaveValue('81')
    await expect(panel).toContainText('Prairie Oil')
    await expect(panel).toContainText('Region 5')
    await capture('overview-mobile')
    await panel.getByRole('button', { name: 'My land' }).tap()
    await expect(panel.getByRole('combobox', { name: 'Inspect plot' }).locator('option')).toHaveCount(4)
    await panel.getByLabel('Previous plot').tap()
    await expect(panel.getByRole('combobox', { name: 'Inspect plot' })).toHaveValue('81')
    await expect(panel).toContainText('4 of 81')
    await capture('overview-mine')
    await panel.getByRole('button', { name: 'View plot 81' }).tap()
    await expect(phone.getByLabel('Zoom to property')).toHaveValue('81')
    await capture('overview-zoom')
    await open.tap()
    await panel.getByLabel('Overview filter').selectOption('closed')
    await expect(panel.getByRole('combobox', { name: 'Inspect plot' })).toHaveValue('80')
    await expect(panel.getByLabel('Next plot')).toBeDisabled()
    await panel.getByRole('button', { name: 'Show whole board' }).tap()
    await expect(phone.getByLabel('Zoom to property')).toHaveValue('')
    const moves = phone.getByRole('button', { name: 'Recent moves', exact: true })
    const recent = phone.getByRole('dialog', { name: 'Recent moves' })
    const options = recent.getByLabel('Choose a move').locator('option')
    const back = phone.getByRole('button', { name: 'Back to live', exact: true })
    await moves.tap()
    await expect(options).toHaveCount(3)
    await expect(recent).toContainText('Prairie Oil')
    await capture('recent-mobile')
    await recent.getByLabel('Older move').tap()
    await recent.getByRole('button', { name: 'Plot 2', exact: true }).tap()
    await capture('recent-pipeline')
    await recent.getByRole('button', { name: 'View plot 2' }).tap()
    await expect(phone.getByLabel('Zoom to property')).toHaveValue('2')
    await back.tap()
    await expect(phone.getByLabel('Zoom to property')).toHaveValue('')
    await moves.tap()
    await recent.getByLabel('Move type').selectOption('mine')
    await expect(options).toHaveCount(2)
    await recent.getByLabel('Move period').selectOption('all')
    await expect(options).toHaveCount(3)
    await recent.getByLabel('Move type').selectOption('fire')
    await expect(recent).toContainText('No board changes')
    await recent.getByRole('button', { name: 'Show all recent moves' }).tap()
    await expect(options).toHaveCount(4)
    await recent.locator('[data-parcel="81"] polygon').tap()
    await recent.getByRole('button', { name: 'View well 81-01' }).tap()
    await expect(phone.locator('[data-review-well="81-01"]')).toHaveCount(1)
    await capture('recent-well')
    await back.tap()
    await expect(phone.locator('[data-review-well]')).toHaveCount(0)
    await phone.getByTestId('solo-board').tap()
    await expect(phone.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    const finder = phone.getByLabel('Find a property')
    await finder.tap({ timeout: 45000 })
    await phone.locator('.plot-float .recent-open').tap()
    await recent.getByRole('button', { name: 'View well 81-01' }).tap()
    await expect(finder).toContainText('#81')
    await expect(back).toBeVisible()
    await capture('recent-3d')
    await back.tap()
    await expect(finder).toContainText('Find land')
    await phone.getByTestId('back-to-controls').tap()
    await phone.getByTestId('phone-properties').tap()
    // A live opponent drills four times. Reviewing a prior route must never
    // consume the active player's confirmation or move our camera for them.
    async function drill(site: string) {
      await ada.getByTestId('site-' + site).tap()
      await ada.getByTestId('drill').tap()
      await ada.getByTestId('continue').tap()
    }
    await moves.tap()
    await recent.getByLabel('Older move').tap()
    await recent.getByRole('button', { name: 'Plot 2', exact: true }).tap()
    await tv.goto('http://127.0.0.1:' + addr.port + '/#/watch/' + watchCode)
    await tv.getByLabel('Find a property').click({ timeout: 45000 })
    await tv.locator('.plot-float .recent-open').click()
    const broadcast = tv.getByRole('dialog', { name: 'Recent moves' })
    await expect(broadcast.getByLabel('Move type').locator('[value="mine"]')).toHaveCount(0)
    await broadcast.getByLabel('Move type').selectOption('drill')
    await broadcast.getByRole('button', { name: 'Follow live' }).click()
    await drill('1-01')
    await drill('1-02')
    await expect(broadcast.getByText('View well 1-02')).toBeVisible()
    await expect(broadcast.locator('option:checked').filter({ hasText: '#1-02' })).toHaveCount(1)
    expect(
      await broadcast.locator('.move-receipt p').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(20)
    expect(
      await broadcast.evaluate(
        (el) => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth,
      ),
    ).toBe(true)
    if (process.env.CAPTURE_DIR)
      await tv.screenshot({ path: process.env.CAPTURE_DIR + '/following-tv.png', timeout: 45000 })
    await tv.close()
    const position = recent.getByLabel('Choose a move')
    await expect(position).toHaveValue('22-6')
    await expect(recent.getByRole('button', { name: 'Plot 2', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const twoNew = recent.getByRole('button', { name: '2 new' })
    await expect(twoNew).toBeVisible()
    await capture('catch-up-mobile')
    await twoNew.tap()
    await expect(recent.getByText('View well 1-01')).toBeVisible()
    await recent.getByText('View well 1-01').tap()
    await expect(phone.locator('[data-review-well="1-01"]')).toBeVisible()
    await drill('1-03')
    await expect(phone.locator('[data-review-well="1-01"]')).toBeVisible()
    const more = phone.locator('.move-return .move-catch')
    await expect(more).toHaveText('2 new')
    await capture('catch-up-field')
    await more.tap()
    await expect(recent.getByText('View well 1-02')).toBeVisible()
    await recent.getByRole('button', { name: 'Follow live' }).tap()
    await expect(recent.getByText('View well 1-03')).toBeVisible()
    await drill('1-04')
    await expect(recent.getByText('View well 1-04')).toBeVisible()
    await expect(recent.locator('.move-catch')).toHaveCount(0)
    await capture('following-mobile')
    await recent.getByLabel('Older move').tap()
    await expect(recent.locator('.move-follow')).toHaveAttribute('aria-pressed', 'false')
    await recent.getByLabel('Older move').press('ArrowLeft')
    await expect(recent.getByText('View well 1-02')).toBeVisible()
    await recent.getByLabel('Older move').press('Home')
    await expect(recent.getByText('View well 1-04')).toBeVisible()
    await recent.getByRole('button', { name: 'Back to live board' }).tap()
    await phone.setViewportSize({ width: 320, height: 610 })
    await open.tap()
    await expect(panel).toBeVisible()
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await phone.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await moves.tap()
    await expect(recent).toBeVisible()
    expect(await recent.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await ada.getByTestId('end').tap()
    await expect(recent).toBeHidden()
  } finally {
    await Promise.all([...pages, tv].map((p) => p.close()))
    await server.close()
  }
})
