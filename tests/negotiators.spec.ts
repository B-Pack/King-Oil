import manifest from '../package.json' with { type: 'json' }
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { presetConfig, sites } from '../packages/config/src/index'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'

const cases = {
  land: 'a computer seeks new drilling land, negotiates privately and resumes after one deal',
  rescue: 'a computer sells to cover its drilling bill on a small phone',
  rate: 'a computer proposes a discounted pipeline rate on desktop',
}
for (const [scenario, title] of Object.entries(cases))
  test(title, async ({ browser }, info) => {
    const path = info.outputPath('negotiation.sqlite')
    const store = new Store(path)
    const { game, actor, token } = store.access({
      type: 'solo',
      name: 'Clara',
      company: 'Prairie Oil',
      colour: 'red',
      publicCash: false,
      bots: ['hard'],
      setup: {
        config: {
          ...presetConfig(scenario === 'rate' ? 'sandbox' : 'expanded'),
          agreements: scenario === 'rate',
          properties: 18,
          computerOffers: true,
          offerSeconds: 90,
          offerInterval: 2,
          assistance: 'experienced',
        },
      },
    })
    store.close()
    const [person, bot] = game.seats
    person.plots = [2, 3]
    bot.plots = [1]
    game.active = bot.id
    game.phase = 'end'
    game.turn = 8
    game.round = 4
    game.hold = null
    game.botSpeed = 'fast'
    if (scenario === 'rate') {
      game.pipes = [{ from: 2, to: 1, id: 'first' }]
      for (const plot of [1, 2])
        for (const site of sites.filter((s) => s.plot === plot).slice(0, plot === 1 ? 3 : 4)) {
          game.strikes.push({
            siteId: site.id,
            seatId: plot === 1 ? bot.id : actor,
            outcome: 'shallow',
            cost: 2000,
            at: 1,
          })
        }
    } else if (scenario === 'rescue') {
      game.bank += bot.cash
      bot.cash = 0
      game.phase = 'debt'
      game.debt = { to: 'bank', category: 'drill', amount: 6000, plot: 1 }
      game.strikes.push({ siteId: '1-01', seatId: bot.id, outcome: 'dry', cost: 6000, at: 1 })
    } else
      for (const site of sites.filter((s) => s.plot === 1 || s.plot === 3))
        game.strikes.push({
          siteId: site.id,
          seatId: site.plot === 1 ? bot.id : actor,
          outcome: 'dry',
          cost: 6000,
          at: 1,
        })
    const db = new DatabaseSync(path)
    db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), game.code)
    db.close()
    const server = createGameServer(path)
    server.http.listen(0, '127.0.0.1')
    await once(server.http, 'listening')
    const addr = server.http.address()
    if (!addr || typeof addr === 'string') throw Error('Missing port')
    const page = await browser.newPage({
      viewport:
        scenario === 'rate'
          ? { width: 1366, height: 900 }
          : scenario === 'rescue'
            ? { width: 360, height: 740 }
            : { width: 390, height: 844 },
      hasTouch: true,
      isMobile: scenario !== 'rate',
      reducedMotion: 'reduce',
    })
    const id = (key: string) => page.getByTestId(key)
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
      await page.goto('http://127.0.0.1:' + addr.port + '/#/room/' + game.code)
      await expect(id('offer-clock')).toBeVisible()
      if (scenario === 'rate') {
        await expect(id('accept-rate')).toContainText('$3,000')
        await expect(page.locator('.viewport canvas')).toBeVisible()
        await expect(page.getByText(/each bill falls by/)).toContainText('$1,500')
        if (process.env.CAPTURE_DIR) await expect(id('board-event')).toBeHidden()
        await capture('rate-offer')
        await id('accept-rate').tap()
        await expect(id('cash')).toHaveText('$83,000')
        await expect(id('draw')).toBeEnabled()
        return
      }
      if (scenario === 'rescue') {
        await expect(id('offer-impact')).toContainText('is raising cash')
        await expect(id('accept')).toContainText('$10,000')
        await capture('rescue')
        await id('accept').tap()
        await expect(id('cash')).toHaveText('$70,000')
        await expect(id('draw')).toBeEnabled()
        return
      }
      await expect(id('offer-impact')).toContainText('$80,000 → $89,000')
      await capture('land-offer')
      await id('solo-pause').tap()
      await expect(id('offer-clock')).toHaveText(/Paused · (90|8[0-9]|7[0-9])s/)
      const settings = page.getByLabel('Settings', { exact: true })
      const receive = page.getByRole('switch', { name: 'Receive computer offers' })
      const close = page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })
      await settings.tap()
      await expect(receive).toBeChecked()
      await receive.tap()
      await expect(receive).not.toBeChecked()
      await expect(page.getByText(/Your current negotiation stays open/)).toBeVisible()
      await capture('quiet')
      await close.tap()
      await page.reload()
      await expect(id('offer-clock')).toContainText('Paused')
      await id('solo-pause').tap()
      await expect(id('accept')).toBeEnabled()
      await expect(id('counter')).toBeDisabled()
      await id('trade-price').fill('22000')
      await id('counter').tap()
      await expect(page.getByText('Final offer', { exact: true })).toBeVisible()
      await expect(id('counter')).toHaveCount(0)
      const prices = page.getByRole('list', { name: 'Price history' })
      await expect(prices).toContainText('$9,000')
      await expect(prices).toContainText('$22,000')
      await expect(prices).toContainText('$17,000')
      await capture('counter')
      await id('accept').tap()
      await expect(id('cash')).toHaveText('$97,000')
      await expect(id('draw')).toBeEnabled()
      await id('turn-history').tap()
      await id('offer-history').locator('summary').tap()
      await expect(id('offer-history')).toContainText('You received $17,000')
      await expect(id('offer-history')).toContainText('Your counter$22,000')
      await capture('offer-history')
      await id('close-history').tap()
      await settings.tap()
      await expect(receive).not.toBeChecked()
      await receive.tap()
      await expect(receive).toBeChecked()
      await expect(id('frontend-version')).toHaveText('Frontend v' + manifest.version)
      await expect(id('server-version')).toHaveText('Server v' + manifest.version)
      await capture('settings')
      await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).tap()
      await page.route('**/version', (route) => route.abort())
      await page.getByLabel('Settings', { exact: true }).tap()
      await expect(id('server-version')).toHaveText('Server Unavailable')
      await expect(id('frontend-version')).toHaveText('Frontend v' + manifest.version)
      await page.unroute('**/version')
      await page.getByRole('button', { name: 'Check server again' }).tap()
      await expect(id('server-version')).toHaveText('Server v' + manifest.version)
    } finally {
      await page.close()
      await server.close()
    }
  })
