import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'
import { gamePlan, presetConfig } from '../packages/config/src/index'

test('a private discovery and a paid survey before buying land on the same turn', async ({
  browser,
}, info) => {
  const path = info.outputPath('surveys.sqlite')
  const store = new Store(path)
  const config = {
    ...presetConfig('tycoon'),
    properties: 18,
    assistance: 'standard' as const,
    walkthroughs: false,
  }
  const {
    game: { code },
  } = store.access({ type: 'create', publicCash: false, setup: { config } })
  const seats = [
    store.access({ type: 'join', code, name: 'Clara', colour: 'red' }),
    store.access({ type: 'join', code, name: 'Max', colour: 'blue' }),
  ]
  const game = store.read(code)
  store.close()
  // Stage a regular turn on a disposable board. All actions and readings use the real server.
  game.turn = 3
  game.phase = 'draw'
  game.active = seats[0].actor
  game.plotCount = 18
  game.seats.forEach((p, i) => (p.plots = [i + 1]))
  const deck = gamePlan(config, 2).cards
  game.deck = [deck.find((c) => c.event === 'discovery')!, deck.find((c) => c.purchase)!]
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const addr = server.http.address()
  if (!addr || typeof addr === 'string') throw Error('Missing port')
  const pages = await Promise.all(
    seats.map(() =>
      browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
      }),
    ),
  )
  const [phone, other] = pages
  const id = (name: string) => phone.getByTestId(name)
  const capture = async (name: string) => {
    if (!process.env.CAPTURE_DIR) return
    mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
    await phone.evaluate(() => document.fonts.ready)
    await phone.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png' })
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
    await id('draw').tap()
    await expect(id('discovery-plot')).toContainText('Plot 1 · Owned')
    await expect(id('discovery-plot')).not.toContainText('Plot 2 ·')
    await id('discovery-plot').selectOption('4')
    await expect(other.getByTestId('free-survey')).toHaveCount(0)
    await capture('discovery-choice')
    await id('free-survey').tap()
    await expect(id('survey-report')).toContainText('Plot 4 · Free Wildcat')
    await expect(id('free-survey')).toHaveCount(0)
    await expect(id('cash')).toHaveText('$80,000')
    await expect(other.getByTestId('wildcat-card')).toContainText('Geological discovery')
    await expect(other.locator('body')).not.toContainText('signal across the property')
    await capture('discovery')
    const original = await id('survey-report').innerText()
    await phone.reload()
    await expect(id('survey-report')).toHaveText(original, { useInnerText: true })
    await id('continue').tap()
    await id('draw').tap()
    await id('continue').tap()
    await id('declare-1').tap()
    await id('site-1-01').tap()
    await id('drill').tap()
    await id('continue').tap()
    await id('plot-3').tap()
    await expect(id('hint')).toContainText('plot 3')
    await expect(id('survey-before-buy')).toContainText('$2,500')
    await capture('before-buying')
    const cash = Number((await id('cash').innerText()).replace(/\D/g, ''))
    await id('survey-before-buy').tap()
    await expect(id('survey-report')).toContainText('Plot 3 · $2,500 paid')
    await expect(id('cash')).toHaveText('$' + (cash - 2500).toLocaleString('en-US'))
    await expect(id('buy')).toBeEnabled()
    await expect(id('survey-before-buy')).toHaveCount(0)
    await capture('paid-survey')
    await id('plot-4').tap()
    await expect(id('survey-report')).toContainText('Plot 4 · Free Wildcat')
    await expect(id('survey-before-buy')).toHaveCount(0)
    await id('plot-3').tap()
    await expect(id('survey-report')).toContainText('Plot 3')
    await other.getByTestId('phone-properties').tap()
    await expect(other.getByTestId('surveys')).not.toContainText('signal across the property')
    await id('buy').tap()
    await expect(id('continue')).toBeEnabled()
    await id('continue').tap()
    await id('phone-properties').tap()
    await expect(id('survey-report')).toHaveCount(2)
    await id('surveys').scrollIntoViewIfNeeded()
    await capture('reports')
  } finally {
    await Promise.all(pages.map((p) => p.close()))
    await server.close()
  }
})
