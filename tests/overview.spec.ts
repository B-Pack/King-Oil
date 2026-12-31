import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { expect, test } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'
import { Store } from '../apps/server/src/store'
import { presetConfig } from '../packages/config/src/index'
import { playerColours } from '../packages/protocol/src/index'

test('field overview finds holdings on a full table and yields to the next player', async ({
  browser,
}, info) => {
  const path = info.outputPath('overview.sqlite')
  const store = new Store(path)
  const config = { ...presetConfig('tycoon'), properties: 81, assistance: 'experienced' as const }
  const {
    game: { code },
  } = store.access({ type: 'create', publicCash: false, setup: { config } })
  const names = ['Ada', 'Beau', 'Cy', 'Dan', 'Eve', 'Flo', 'Gabe', 'Hal', 'Ivy', 'Jon', 'Kay', 'Lou']
  const players = playerColours.map((colour, i) =>
    store.access({ type: 'join', code, name: names[i], colour }),
  )
  const game = store.read(code)
  store.close()
  game.active = players[0].actor
  game.phase = 'end'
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
    await phone.setViewportSize({ width: 320, height: 610 })
    await open.tap()
    await expect(panel).toBeVisible()
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await phone.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await open.tap()
    await expect(panel).toBeVisible()
    await ada.getByTestId('end').tap()
    await expect(panel).toBeHidden()
  } finally {
    await Promise.all(pages.map((p) => p.close()))
    await server.close()
  }
})
