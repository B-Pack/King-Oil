import { once } from 'node:events'
import { test, expect } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'
import manifest from '../apps/server/package.json' with { type: 'json' }

test('production same-origin browsers can host, join from a phone and start solo', async ({ browser }) => {
  // Production guards must also work when the initial polling GET omits Origin.
  const origins: string[] = []
  const game = createGameServer(':memory:', { production: true, origins, socketPath: '/socket.io/' })
  game.http.listen(0, '127.0.0.1')
  await once(game.http, 'listening')
  const binding = game.http.address()
  if (!binding || typeof binding === 'string') throw Error('Missing port')
  const base = 'http://127.0.0.1:' + binding.port
  origins.push(base)
  const desktop = await browser.newPage({ reducedMotion: 'reduce' })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const solo = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const offsite: string[] = []
  const handshakes: number[] = []
  try {
    for (const page of [desktop, phone, solo]) {
      page.on('request', (req) => {
        const url = new URL(req.url())
        if (url.protocol.startsWith('http') && url.origin !== base) offsite.push(url.origin)
      })
      page.on('response', (res) => {
        const url = new URL(res.url())
        if (url.pathname === '/socket.io/' && !url.searchParams.has('sid')) handshakes.push(res.status())
      })
    }
    await desktop.goto(base)
    await expect(desktop.locator('meta[name="king-oil-version"]')).toHaveAttribute(
      'content',
      manifest.version,
    )
    expect(await desktop.evaluate(() => fetch('/version').then((r) => r.json()))).toEqual({
      version: manifest.version,
    })
    await desktop.getByRole('button', { name: 'Host game', exact: true }).click({ timeout: 45000 })
    await expect(desktop.getByTestId('room-code')).toBeVisible()
    const code = (await desktop.getByTestId('room-code').innerText()).trim()
    await phone.goto(base + '/#/join/' + code)
    await phone.getByLabel('Player name').fill('Alex')
    await phone.getByRole('button', { name: 'red', exact: true }).tap()
    await phone.getByRole('button', { name: 'Join room' }).tap()
    await expect(phone.getByTestId('ready')).toBeEnabled()
    await phone.close()
    await desktop.close()
    await solo.goto(base + '/#/solo')
    await solo.getByLabel('Player name').fill('Robin')
    await solo.getByTestId('start-solo').tap()
    await expect(solo.getByTestId('phone-solo-speed')).toBeVisible()
    expect(offsite).toEqual([])
    expect(handshakes.length).toBeGreaterThanOrEqual(3)
    expect(handshakes.every((status) => status === 200)).toBe(true)
  } finally {
    await Promise.all([desktop.close(), phone.close(), solo.close()])
    await game.close()
  }
})
