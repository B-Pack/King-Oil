import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'
import { Store } from '../apps/server/src/store'
import { presetConfig, sites } from '../packages/config/src/index'
import { playerColours } from '../packages/protocol/src/index'

test('a disconnected player returns to the bank, reviews missed moves and payments, then confirms their own bill', async ({
  browser,
}, info) => {
  const path = info.outputPath('recovery.sqlite')
  const store = new Store(path)
  const {
    game: { code },
  } = store.access({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('classic'), assistance: 'experienced' } },
  })
  const players = playerColours
    .slice(0, 2)
    .map((colour, i) => store.access({ type: 'join', code, name: i ? 'Beau' : 'Ada', colour }))
  const game = store.read(code)
  store.close()
  game.active = players[0].actor
  game.phase = 'drill'
  game.turn = 1
  game.remaining = 1
  game.card = { kind: 'royalty', max: 1, rate: 3000, purchase: false }
  game.seats.forEach((s, i) => {
    s.plots = [i + 1]
    for (const site of sites.filter((site) => site.plot === i + 1).slice(0, 4))
      game.strikes.push({ siteId: site.id, seatId: s.id, at: 1, cost: 2000, outcome: 'shallow' })
  })
  game.pipes = [{ id: 'route', from: 1, to: 2 }]
  const db = new DatabaseSync(path)
  db.prepare('update rooms set snapshot=? where code=?').run(JSON.stringify(game), code)
  db.close()
  async function start(port: number) {
    const server = createGameServer(path)
    server.http.listen(port, '127.0.0.1')
    await once(server.http, 'listening')
    return server
  }
  let server = await start(0)
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('Missing port')
  const pages = await Promise.all(
    players.map(() =>
      browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce',
      }),
    ),
  )
  const [ada, phone] = pages
  const id = (name: string) => phone.getByTestId(name)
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
      await page.goto('http://127.0.0.1:' + address.port + '/#/room/' + code)
      await expect(page.getByTestId('active-player')).toBeVisible()
    }
    await id('phone-bank').tap()
    await expect
      .poll(() =>
        phone.evaluate(
          () => Object.keys(localStorage).filter((k) => k.startsWith('king-oil:progress:')).length,
        ),
      )
      .toBe(1)
    await expect(id('review-away')).toHaveCount(0)
    // Restart the real server. Hold one handset offline until the opponent finishes.
    await phone.context().setOffline(true)
    await server.close()
    await expect(phone.getByText('Reconnecting to the table…')).toBeVisible()
    server = await start(address.port)
    await expect(ada.getByText('Reconnecting to the table…')).toHaveCount(0)
    await ada.getByTestId('site-1-05').tap()
    await ada.getByTestId('drill').tap()
    await ada.getByTestId('continue').tap()
    await ada.getByTestId('end').tap()
    await expect(ada.getByTestId('active-player')).toHaveAttribute('data-seat', players[1].actor)
    await expect(ada.getByTestId('review-away')).toHaveCount(0)
    await phone.context().setOffline(false)
    await expect(id('review-away')).toBeVisible({ timeout: 30000 })
    await expect(id('review-away')).toContainText('−$4,000')
    await expect(id('review-away')).toContainText('1 board change')
    await expect(id('phone-bank')).toHaveAttribute('aria-current', 'page')
    await capture('away-mobile')
    await id('review-away').tap()
    await expect(phone.getByLabel('Turns to review')).toHaveValue('away')
    await expect(id('recap')).toContainText('Paid $4,000')
    await expect(id('activity-log').getByRole('button', { name: /Well 1-05/ })).toBeVisible()
    await expect(id('return-action')).toContainText('Your turn')
    await capture('away-recap')
    await id('activity-log').getByRole('button', { name: 'My cash' }).tap()
    await expect(id('personal-payments').locator('li')).toHaveCount(1)
    await expect(id('personal-payments')).toContainText('To Ada')
    await id('close-history').tap()
    await expect(id('phone-bank')).toHaveAttribute('aria-current', 'page')
    await phone.reload()
    await expect(id('continue')).toBeEnabled()
    await expect(id('review-away')).toHaveCount(0)
    await id('turn-history').tap()
    await phone.getByLabel('Turns to review').selectOption('away')
    await expect(id('recap')).toContainText('Paid $4,000')
    await phone.setViewportSize({ width: 320, height: 640 })
    expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
    await phone.setViewportSize({ width: 1340, height: 820 })
    await id('activity-log')
      .getByRole('button', { name: /Well 1-05/ })
      .tap()
    await expect(id('inspect')).toContainText('Plot 1')
    await expect(phone.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await expect(phone.getByLabel('Next missed move')).toBeDisabled()
    if (process.env.CAPTURE_DIR) await phone.waitForTimeout(1800)
    await capture('away-desktop')
    await id('close-history').tap()
    await id('continue').tap()
    await expect(id('draw')).toBeEnabled()
  } finally {
    await Promise.all(pages.map((page) => page.close()))
    await server.close()
  }
})
