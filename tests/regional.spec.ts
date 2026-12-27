import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test, expect } from '@playwright/test'
import { presetConfig } from '../packages/config/src/index'
import { playerColours } from '../packages/protocol/src/index'
import { Store } from '../apps/server/src/store'
import { createGameServer } from '../apps/server/src/server'

test('regional announcements follow ownership without interrupting other menus', async ({
  browser,
}, info) => {
  const path = info.outputPath('regional.sqlite')
  const store = new Store(path)
  const config = { ...presetConfig('tycoon'), assistance: 'experienced' as const }
  const {
    game: { code },
  } = store.access({ type: 'create', setup: { config }, publicCash: false })
  const players = playerColours.map((colour, i) =>
    store.access({ type: 'join', colour, name: ['Ava', 'Bo', 'Cy'][i] ?? 'Seat ' + (i + 1), code }),
  )
  const connected = new Set(players.map((p) => p.actor))
  for (const { actor } of players)
    store.command(
      { actor, code },
      { revision: store.read(code).revision, id: randomUUID(), action: { type: 'ready', ready: true } },
      connected,
    )
  store.command(
    { actor: players[0].actor, code },
    { revision: store.read(code).revision, id: randomUUID(), action: { type: 'start' } },
    connected,
  )
  const game = store.read(code)
  store.close()
  // Stand in for completed opening turns on this disposable twelve-seat save.
  game.phase = 'draw'
  game.hold = null
  game.active = players[0].actor
  game.turn = 1
  game.seats.forEach((s, i) => (s.plots = [[27, 1], [36], [37]][i] ?? [i + 1]))
  game.strikes = [{ siteId: '36-01', seatId: players[1].actor, at: 1, outcome: 'deep', cost: 6000 }]
  for (const [index, id] of ['shortage', 'moratorium'].entries()) {
    const i = game.deck.findIndex((c) => c.event === id)
    ;[game.deck[index], game.deck[i]] = [game.deck[i], game.deck[index]]
  }
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify(game), code)
  db.close()
  const server = createGameServer(path)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('Expected a test port')
  const pages = await Promise.all(
    players.slice(0, 3).map(async ({ actor, token }) => {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        reducedMotion: 'reduce',
      })
      await p.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
        seatId: actor,
        code,
        token,
      })
      await p.goto('http://127.0.0.1:' + address.port + '/#/room/' + code)
      return p
    }),
  )
  const [drawer, affected, other] = pages
  try {
    await affected.getByTestId('phone-bank').tap()
    await other.getByTestId('phone-bank').tap()
    for (const effect of ['+25% production royalties', 'Drilling suspended']) {
      await drawer.getByTestId('draw').tap()
      const panel = drawer.getByTestId('regional-draw')
      await expect(panel).toContainText(effect)
      await expect(panel).toContainText('Your first property, plot 27')
      const notice = affected.getByTestId('regional-banner')
      await expect(notice).toContainText('Region 2 — plots 19–36')
      await expect(notice).toContainText(effect)
      await expect(affected.getByTestId('phone-bank')).toHaveAttribute('aria-current', 'page')
      await expect(other.getByTestId('regional-banner')).toHaveCount(0)
      await other.getByTestId('turn-history').tap()
      await expect(other.getByTestId('activity-log')).toContainText(effect)
      await expect(other.getByTestId('activity-log')).toContainText('Ava’s first property, plot 27')
      await other.getByTestId('turn-history').tap()
      if (process.env.CAPTURE_DIR) {
        mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
        const name = effect.startsWith('+') ? 'shortage' : 'moratorium'
        await drawer.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '-drawer.png' })
        await affected.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '-competitor.png' })
      }
      await drawer.getByTestId('continue').tap()
      await expect(notice).toHaveCount(0)
    }
  } finally {
    await Promise.all(pages.map((p) => p.close()))
    await server.close()
  }
})
