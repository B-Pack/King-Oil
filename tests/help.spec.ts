import { test, expect } from '@playwright/test'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { once } from 'node:events'
import { createGameServer } from '../apps/server/src/server'
import { Store } from '../apps/server/src/store'
import { presetConfig } from '../packages/config/src/index'

test('new and experienced players can read help across layouts without changing a live deadline', async ({
  browser,
}) => {
  mkdirSync('.local', { recursive: true })
  const folder = mkdtempSync('.local/guide-')
  const db = folder + '/db.sqlite'
  const store = new Store(db)
  const config = {
    ...presetConfig('sandbox'),
    maxPlayers: 2,
    startingCash: 65000,
    turnSeconds: 90,
    victory: 'rounds' as const,
    target: 7,
    auctionSeconds: 23,
    expansion: true,
  }
  config.events.rebate!.enabled = true
  const { game } = store.access({ type: 'create', publicCash: false, setup: { config } })
  const code = game.code
  const server = createGameServer(db)
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('No address')
  const origin = 'http://127.0.0.1:' + address.port
  const pages = await Promise.all(
    [
      { width: 390, height: 844 },
      { width: 1366, height: 900 },
    ].map((viewport) =>
      browser.newPage({ viewport, hasTouch: true, isMobile: viewport.width < 500, reducedMotion: 'reduce' }),
    ),
  )
  const errors: string[] = []
  try {
    for (const [i, p] of pages.entries()) {
      p.on('pageerror', (e) => errors.push(e.message))
      await p.goto(origin + '/#/join/' + code)
      await p.getByLabel('Player name').fill(['Hope', 'Cliff'][i])
      await p.getByRole('button', { name: i ? 'blue' : 'red', exact: true }).click()
      await p.getByRole('button', { name: 'Join room' }).click()
      const welcome = p.getByTestId('welcome')
      await expect(welcome).toContainText('7 rounds')
      await welcome.getByRole('button', { name: 'Quick start' }).click()
      const book = p.getByRole('dialog', { name: 'How to play' })
      await expect(book).toContainText('Welcome to King Oil')
      await book.getByText('Quick reference', { exact: true }).click()
      await expect(book).toContainText('23s per bidder')
      await expect(book).toContainText('Tax rebate')
      await expect(book).toContainText('$65,000')
      await expect(book).not.toContainText('Geological discovery')
      if (process.env.CAPTURE_DIR) {
        mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
        await p.screenshot({ path: process.env.CAPTURE_DIR + '/help-' + (i ? 'desktop' : 'phone') + '.png' })
      }
      await book.getByText('Drilling', { exact: true }).click()
      await expect(book.getByRole('heading', { name: 'Drilling for oil' })).toBeVisible()
      await book.getByRole('searchbox').fill('rebate')
      await book.getByRole('button', { name: /· Tax rebate/ }).click()
      await expect(book.locator('article')).toContainText('Drawing company')
      await expect(book.locator('article')).toContainText('unpaid balance')
      if (process.env.CAPTURE_DIR)
        await p.screenshot({
          path: process.env.CAPTURE_DIR + '/rebate-' + (i ? 'desktop' : 'phone') + '.png',
        })
      await book.getByText('Assistance', { exact: true }).click()
      await book.getByRole('button', { name: 'Experienced' }).click()
      await book.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(welcome).toHaveCount(0)
      await p.reload()
      await expect(p.getByTestId('ready')).toBeEnabled()
      await expect(welcome).toHaveCount(0)
      await p.getByTestId('ready').click()
    }
    await pages[0].getByTestId('start').click()
    await expect.poll(() => store.read(code).phase).toBe('land')
    const first = store.read(code)
    const active = pages[first.seats.findIndex((s) => s.id === first.active)]
    await active.getByTestId('continue').click()
    await expect(active.getByTestId('plot-1')).toBeVisible()
    const before = store.read(code)
    expect(before.idleDeadline).toBeGreaterThan(Date.now())
    await expect(active.getByTestId('hint')).toHaveCount(0)
    await active.getByRole('button', { name: 'Rules' }).click()
    const book = active.getByRole('dialog', { name: 'How to play' })
    await expect(book).toContainText('keeps running')
    await book.getByText('Assistance', { exact: true }).click()
    await book.getByRole('button', { name: 'Beginner' }).click()
    await book.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(active.getByTestId('hint')).toContainText('Choose land')
    await active.getByTestId('hint').getByRole('button').first().click()
    await expect(book.getByRole('heading', { name: 'Buying land' })).toBeVisible()
    await book.getByRole('button', { name: 'Close', exact: true }).click()
    await active.getByTestId('plot-1').click()
    active.once('dialog', async (d) => d.dismiss())
    await active.getByTestId('buy').click()
    expect(store.read(code)).toEqual(before)
    expect(errors).toEqual([])
  } finally {
    for (const p of pages) await p.close()
    await server.close()
    store.close()
    rmSync(folder, { recursive: true, force: true })
  }
})
