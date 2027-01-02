import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { frame } from '../packages/engine/src/state'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'
import { presetConfig, sites } from '../packages/config/src/index'

for (const auction of [false, true]) {
  test(
    auction
      ? 'bidder sees both projected pipeline totals before bidding'
      : 'all start-of-turn routes settle on one screen',
    async ({ browser }, info) => {
      const path = info.outputPath('routes.sqlite')
      const store = new Store(path)
      const config = { ...presetConfig('tycoon'), properties: 18, assistance: 'experienced' as const }
      const {
        game: { code },
      } = store.access({ type: 'create', publicCash: false, setup: { config } })
      const seats = [
        store.access({ type: 'join', code, name: 'Ada', colour: 'red' }),
        store.access({ type: 'join', code, name: 'Max', colour: 'blue' }),
        store.access({ type: 'join', code, name: 'Sam', colour: 'green' }),
      ]
      const game = store.read(code)
      store.close()
      game.turn = 4
      game.productionBook = {
        rows: auction
          ? [{ turn: 2, revision: game.revision, seatId: seats[1].actor, plot: 2, amount: 12000 }]
          : [],
      }
      game.deck = [{ kind: 'royalty', rate: 3000, purchase: false, max: 1 }]
      game.cursor = 0
      game.plotCount = 18
      game.phase = 'end'
      game.active = seats[0].actor
      game.seats[0].plots = [1]
      game.seats[1].plots = [2]
      game.seats[2].plots = [3, 6]
      for (const [from, to] of [
        [1, 2],
        [3, 2],
        [2, 6],
      ])
        game.pipes.push({ from, to, id: String(game.pipes.length) })
      for (const [plot, n, seat] of [
        [1, 5, 0],
        [2, 4, 1],
        [3, 4, 2],
        [6, 5, 2],
      ]) {
        for (const site of sites.filter((s) => s.plot === plot).slice(0, n))
          game.strikes.push({
            siteId: site.id,
            seatId: game.seats[seat].id,
            outcome: 'shallow',
            cost: 2000,
            at: 1,
          })
      }
      if (auction) {
        game.phase = 'auction'
        game.active = null
        game.seats[1].eliminated = true
        game.seats[1].cash = 0
        game.nextTurn = seats[2].actor
        game.auction = {
          bankrupt: seats[1].actor,
          bidder: seats[0].actor,
          lots: [2],
          index: 0,
          bid: 0,
          leader: null,
          passed: [],
          deadline: Date.now() + 90000,
          pausedAt: null,
        }
      }
      game.history.push(frame(game, 'Opening position'))
      const db = new DatabaseSync(path)
      db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
      db.close()
      const server = createGameServer(path)
      server.http.listen(0, '127.0.0.1')
      await once(server.http, 'listening')
      const addr = server.http.address()
      if (!addr || typeof addr === 'string') throw Error('Missing port')
      const pages = await Promise.all(
        seats.slice(0, auction ? 1 : 2).map(() =>
          browser.newPage({
            viewport: { width: 390, height: 844 },
            isMobile: true,
            hasTouch: true,
            reducedMotion: 'reduce',
          }),
        ),
      )
      const [ada, max] = pages
      const phone = auction ? ada : max
      async function capture(name: string, page = phone) {
        if (!process.env.CAPTURE_DIR) return
        mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
        await page.evaluate(() => document.fonts.ready)
        await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', timeout: 45000 })
      }
      try {
        for (const [i, p] of pages.entries()) {
          await p.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
            code,
            seatId: seats[i].actor,
            token: seats[i].token,
          })
          await p.goto('http://127.0.0.1:' + addr.port + '/#/room/' + code)
        }
        if (!auction) await ada.getByTestId('end').tap()
        const panel = phone.getByTestId(auction ? 'auction-pipelines' : 'pipeline-statement')
        await expect(panel).toBeVisible()
        if (auction) {
          await expect(panel.locator('.ph-values b')).toHaveText(['$4,000', '$0'])
          await expect(panel.locator('.ph-projection')).toContainText(['If won $5,000', 'If won $4,000'])
          await expect(panel.locator('.ph-projection span')).toHaveText(['+$1,000 income', '+$4,000 cost'])
          await expect(panel).toContainText('Idle')
          await expect(panel).toBeInViewport({ ratio: 1 })
          await expect(ada.getByTestId('bid')).toBeEnabled()
        } else {
          await expect(panel.locator('li')).toHaveCount(2)
          await expect(panel).toContainText('$8,000 total')
          await expect(panel).toContainText('Ada')
          await expect(panel).toContainText('Sam')
          await expect(max.getByTestId('cash')).toHaveText('$72,000')
        }
        if (process.env.CAPTURE_DIR) {
          mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
          await phone.evaluate(() => document.fonts.ready)
          await phone.screenshot({
            path: process.env.CAPTURE_DIR + '/' + (auction ? 'auction' : 'statement') + '.png',
          })
        }
        if (auction) {
          const lot = ada.getByTestId('lot-analysis')
          await lot.locator('summary').tap()
          await expect(lot).toContainText('$12,000 in royalties')
          await expect(lot).toContainText('$75,500')
          await expect(lot).toContainText('Idle while you own both')
          await lot.scrollIntoViewIfNeeded()
          await capture('lot')
          await ada.getByTestId('bid').tap()
          await expect(ada.getByTestId('bid')).toBeDisabled()
        } else {
          await max.getByTestId('continue').tap()
          await expect(max.getByTestId('draw')).toBeEnabled()
          // Ada can plan and inspect current competition while Max plays.
          await ada.getByTestId('phone-pipelines').tap()
          await ada.getByTestId('pipe-to').selectOption('2')
          await expect(ada.getByTestId('pipe')).toBeDisabled()
          await expect(ada.getByTestId('line-network')).toContainText('Sam')
          await ada.getByTestId('plan-route').tap()
          await expect(ada.getByTestId('route-summary')).toContainText('Planned line')
          await expect(ada.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
          if (process.env.CAPTURE_DIR) await ada.waitForTimeout(1400)
          await capture('planner', ada)
          await ada.getByRole('button', { name: 'Close route review' }).tap()
          await max.getByTestId('phone-bank').tap()
          await max.getByRole('button', { name: 'Net worth', exact: true }).tap()
          await expect(max.getByTestId('company-performance')).toContainText('−$8,000')
          await expect(max.getByRole('img', { name: /Net worth history/ })).toBeVisible()
          await max.getByTestId('bank-category').selectOption('payment')
          const entry = max.locator('[data-testid^=entry-]').filter({ hasText: 'Ada' }).first()
          await entry.locator('button').first().tap()
          await max.setViewportSize({ width: 1360, height: 880 })
          await entry.getByTestId('trace-payment').tap()
          const trace = max.getByTestId('route-summary')
          await expect(trace).toContainText('Plot 2 paid plot 1')
          await expect(trace).toContainText('4 wells × $1,000 = $4,000')
          await expect(max.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
          if (process.env.CAPTURE_DIR) await max.waitForTimeout(1800)
          await capture('payment-trace')
          await max.getByRole('button', { name: 'Close route review' }).tap()
          await expect(max.getByTestId('bank-category')).toHaveValue('payment')
          await max.setViewportSize({ width: 390, height: 844 })
          await max.getByTestId('turn-history').tap()
          await expect(max.getByTestId('activity-log').getByTestId('trace-payment')).toHaveCount(2)
          await max.getByTestId('activity-log').getByRole('button', { name: 'My cash' }).tap()
          await expect(max.getByTestId('personal-payments').getByTestId('trace-payment')).toHaveCount(2)
          await max.getByTestId('personal-payments').getByTestId('trace-payment').first().tap()
          await expect(trace).toContainText('$4,000')
          await max.getByTestId('close-history').tap()
          await max.getByTestId('return-action').tap()
          await max.getByTestId('draw').tap()
          await max.getByTestId('continue').tap()
          await max.getByTestId('phone-properties').tap()
          await max.getByTestId('inspect-plot-2').tap()
          const property = max.getByTestId('property-performance')
          await property.locator('summary').tap()
          await expect(property).toContainText('+$12,000')
          await expect(property).toContainText('−$8,000')
          await property.scrollIntoViewIfNeeded()
          await capture('property')
          await max.getByTestId('phone-bank').tap()
          await expect(max.getByTestId('company-performance')).toContainText('50%')
          await capture('account')
        }
      } finally {
        await Promise.all(pages.map((p) => p.close()))
        await server.close()
      }
    },
  )
}
