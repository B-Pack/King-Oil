import { mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'
import { presetConfig, inventory, sites } from '../packages/config/src/index'
import { playerColours } from '../packages/protocol/src/index'

test('all seats fit on TV, offers reach both phones and a pipeline hint opens buying options', async ({
  browser,
}, info) => {
  const path = info.outputPath('offers.sqlite')
  const store = new Store(path)
  const host = store.access({
    type: 'create',
    publicCash: false,
    setup: {
      config: {
        ...presetConfig('sandbox'),
        properties: 18,
        planning: true,
        refineries: true,
        finance: true,
        assistance: 'standard',
      },
    },
  })
  const code = host.game.code
  const players = playerColours.map((colour, i) =>
    store.access({ type: 'join', code, colour, name: ['Clara', 'Ada'][i] ?? 'Seat ' + (i + 1) }),
  )
  const game = store.read(code)
  store.close()
  // A disposable late turn with a buildable route.
  game.active = players[0].actor
  game.phase = 'end'
  game.turn = 12
  game.seats.forEach((s, i) => (s.plots = [i + 1]))
  game.seats[1].plots.push(13)
  game.deck = inventory.filter((card) => card.kind === 'royalty')
  game.strikes = sites
    .filter((s) => s.plot === 1)
    .slice(0, 4)
    .map((s) => ({
      siteId: s.id,
      seatId: players[0].actor,
      at: 1,
      cost: 2000,
      outcome: 'shallow',
    }))
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const addr = server.http.address()
  if (!addr || typeof addr === 'string') throw Error('Missing test port')
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true }
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const a = await browser.newPage(phone)
  const b = await browser.newPage(phone)
  const pages = [tv, a, b]
  try {
    for (const [index, page] of pages.entries()) {
      const seat = [host, ...players][index]
      await page.addInitScript(
        (session) => {
          localStorage.setItem('king-oil:seat', JSON.stringify(session))
          const start = AudioBufferSourceNode.prototype.start
          AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
            // The second sound of the trade jingle plays faster than an ordinary bell.
            if (this.playbackRate.value === 1.25) document.body.dataset.jingle = 'heard'
            return start.apply(this, args)
          }
        },
        { code, token: seat.token, seatId: index === 0 ? null : seat.actor },
      )
      await page.goto('http://127.0.0.1:' + addr.port + '/#/room/' + code)
    }
    const seats = tv.getByRole('list', { name: 'All companies' }).getByRole('button')
    await expect(seats).toHaveCount(12)
    await expect(seats.first()).toBeInViewport({ ratio: 1 })
    await expect(seats.last()).toBeInViewport({ ratio: 1 })
    await seats.first().click()
    await a.getByTestId('hint').getByText('Pipeline available').tap()
    await expect(a.getByTestId('pipe')).toBeEnabled()
    const pipes = a.getByTestId('pipe')
    const refinery = a.getByText('Regional refineries', { exact: true })
    expect((await pipes.boundingBox())!.y).toBeLessThan((await refinery.boundingBox())!.y)
    await b.getByTestId('phone-company').tap()
    await b.getByLabel('Intended action').selectOption({ label: 'Drill plot 13 · choose site later' })
    await b.getByTestId('add-plan').tap()
    await expect(b.getByTestId('plan').locator('.ph-row')).toContainText('Drill plot 13')
    await a.getByTestId('phone-properties').tap()
    await a.getByTestId('offer').tap()
    for (const page of pages) {
      await expect(page.getByTestId('trade-notice')).toBeVisible()
      await expect(page.locator('body')).toHaveAttribute('data-jingle', 'heard')
    }
    await expect(tv.getByTestId('trade-notice')).toContainText('Clara → Ada')
    await expect(a.getByTestId('trade-notice')).toContainText('Offer sent to Ada')
    await expect(b.getByTestId('trade-notice')).toContainText('Trade offer from Clara')
    await expect(b.getByTestId('plan')).toBeVisible()
    if (process.env.CAPTURE_DIR) {
      mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
      await tv.screenshot({ path: process.env.CAPTURE_DIR + '/trade-tv.png' })
      await b.screenshot({ path: process.env.CAPTURE_DIR + '/trade-phone.png' })
    }
    await b.getByTestId('return-action').tap()
    await b.getByTestId('cancel-offer').tap()
    for (const page of pages) await expect(page.getByTestId('trade-notice')).toHaveCount(0)
    await a.getByTestId('end').tap()
    await b.getByTestId('draw').tap()
    await b.getByTestId('continue').tap()
    await b.getByTestId('declare-1').tap()
    await expect(b.getByTestId('drill-plot')).toHaveValue('2')
    await b.getByTestId('confirm-plan').tap()
    await expect(b.getByTestId('drill-plot')).toHaveValue('13')
    await expect(b.getByTestId('cash')).toHaveText('$80,000')
    await b.getByTestId('phone-bank').tap()
    const finance = b.getByTestId('finance')
    await finance.getByRole('spinbutton').fill('15000')
    await expect(finance).toContainText('11% interest · $1,650')
    await finance.getByTestId('borrow').tap()
    await expect(b.getByTestId('cash')).toHaveText('$95,000')
    await expect(finance).toContainText('Owed to Bank · $15,000')
    if (process.env.CAPTURE_DIR)
      await b.screenshot({ path: process.env.CAPTURE_DIR + '/finance-phone.png' })
    await finance.getByRole('button', {name: 'Repay $15,000'}).tap()
    await expect(b.getByTestId('cash')).toHaveText('$80,000')
  } finally {
    await Promise.all(pages.map((p) => p.close()))
    await server.close()
  }
})
