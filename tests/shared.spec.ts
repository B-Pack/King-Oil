import { mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { test, expect, type Page } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'

const capture = async (page: Page, name: string) => {
  if (!process.env.CAPTURE_DIR) return
  mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
  await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', fullPage: true })
}

test('one phone passes control behind a curtain and resumes a private table', async ({ browser }) => {
  const server = process.env.TEST_OFFLINE_KIT ? null : createGameServer(':memory:')
  if (server) {
    server.http.listen(0, '127.0.0.1')
    await once(server.http, 'listening')
  }
  const address = server?.http.address()
  const url = 'http://127.0.0.1:' + (address && typeof address !== 'string' ? address.port : 3074)
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const id = (name: string) => p.getByTestId(name)
  try {
    await p.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(url + '/')
        ? r.continue()
        : r.abort(),
    )
    await p.goto(url)
    await expect(id('play-shared')).toBeVisible()
    await p.evaluate(() => document.fonts.ready)
    await capture(p, 'home')
    await id('play-shared').tap()
    await p.getByRole('button', { name: '4', exact: true }).tap()
    await expect(p.getByLabel('Player 4 name')).toBeVisible()
    await p.getByRole('button', { name: '2', exact: true }).tap()
    await p.getByLabel('Player 1 name').fill('Ada')
    await p.getByLabel('Player 2 name').fill('ada')
    await expect(id('start-shared')).toBeDisabled()
    await p.getByLabel('Player 2 name').fill('Enzo')
    await id('drilling-level').selectOption('medium')
    await capture(p, 'pass-and-play')
    await id('start-shared').tap()
    await expect(id('take-seat')).toBeEnabled()
    await capture(p, 'first-pick')
    const first = await id('handoff').locator('h2').innerText()
    await id('take-seat').tap()
    await id('continue').tap()
    await id('plot-1').tap()
    await id('buy').tap()
    await expect(id('cash')).toHaveText('$68,000')
    await id('continue').tap()
    await expect(id('handoff')).toBeVisible()
    await expect(id('handoff').locator('h2')).not.toHaveText(first)
    await expect(id('cash')).toHaveCount(0)
    await capture(p, 'handoff')
    await p.reload()
    await expect(id('take-seat')).toBeEnabled()
    await expect(id('handoff').locator('h2')).not.toHaveText(first)
    await id('take-seat').tap()
    await id('plot-10').tap()
    await id('buy').tap()
    await expect(id('cash')).toHaveText('$70,000')
    await id('continue').tap()
    await expect(id('handoff').locator('h2')).toHaveText(first)
    await id('take-seat').tap()
    await expect(id('cash')).toHaveText('$68,000')
    await expect(id('draw')).toBeEnabled()
    await id('solo-pause').tap()
    await expect(p.getByText('Game paused', { exact: true })).toBeVisible()
    await id('solo-pause').tap()
    await expect(id('draw')).toBeEnabled()
    expect(errors).toEqual([])
  } finally {
    await p.close()
    await server?.close()
  }
})
