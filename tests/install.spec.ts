import { test, expect, type Page } from '@playwright/test'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'

// Serve real built files beneath either Pages base, with a fake private endpoint
// and a switchable release. No game server, account, or external site is needed.
async function site(base: string) {
  const dist = process.env.PWA_TEST_DIST || 'apps/web/dist'
  const mime: Record<string, string> = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.webmanifest': 'application/manifest+json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
  }
  let updated = false
  const server = createServer((req, res) => {
    const address = new URL(req.url!, 'http://localhost')
    const name = address.pathname.slice(base.length) || 'index.html'
    if (
      !address.pathname.startsWith(base) ||
      !/^(index\.html|sw\.js|manifest\.webmanifest|(assets|icons)\/[\w.-]+)$/.test(name) ||
      address.search ||
      req.headers.authorization ||
      req.method !== 'GET'
    ) {
      res.end('private')
      return
    }
    res.setHeader('Content-Type', mime[extname(name)] || 'application/octet-stream')
    const body = readFileSync(join(dist, name))
    if (updated && name === 'sw.js') res.end(body.toString().replace("BUILD_ID = '", "BUILD_ID = 'next-"))
    else if (updated && name === 'index.html') res.end(body.toString().replace('<title>', '<title>New '))
    else res.end(body)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No test port')
  return {
    url: 'http://127.0.0.1:' + address.port + base,
    update: () => {
      updated = true
    },
    close: () => {
      server.close()
      server.closeAllConnections()
    },
  }
}

async function ready(page: Page, url: string) {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  await expect(page.getByTestId('play-solo')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
    .toBe(url + 'sw.js')
}

test('installable manifest and native prompt, with a phone fallback', async ({ page }) => {
  const host = await site('/')
  try {
    await page.addInitScript(() => {
      window.addEventListener('beforeinstallprompt', (e) => {
        if (e.isTrusted) {
          e.preventDefault()
          e.stopImmediatePropagation()
        }
      })
      Object.defineProperty(navigator, 'userAgent', { value: 'iPhone Safari' })
    })
    await ready(page, host.url)
    const manifest = await page.evaluate(async () => {
      const href = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href
      return (await fetch(href)).json()
    })
    expect(manifest).toMatchObject({ scope: './', start_url: './', display: 'standalone', name: 'King Oil' })
    expect(manifest.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ sizes: '192x192' }),
        expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
      ]),
    )
    await page.getByRole('button', { name: 'Settings' }).click()
    const widget = page.getByTestId('install-app')
    const action = widget.getByRole('button', { name: 'Install King Oil' })
    await action.click()
    await expect(widget.locator('p')).toBeVisible()
    await expect(widget).toContainText('Add to Home Screen')
    if (process.env.CAPTURE_DIR)
      await page.screenshot({ path: join(process.env.CAPTURE_DIR, 'install-phone.png') })
    await page.evaluate(() => {
      const invite = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => window.dispatchEvent(new Event('appinstalled')),
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      })
      window.dispatchEvent(invite)
    })
    await action.click()
    await expect(widget.getByRole('button', { name: 'King Oil installed' })).toBeVisible()
  } finally {
    host.close()
  }
})

test('subpath shell updates, excludes private requests and opens offline', async ({ page, context }) => {
  const host = await site('/King-Oil/')
  try {
    await ready(page, host.url)
    // An explicit relative manifest ID resolves against the origin and
    // collides with sibling Pages sites. Infer it from the scoped start URL.
    const session = await context.newCDPSession(page)
    const { appId } = await session.send('Page.getAppId')
    expect(appId).toEqual(host.url)
    const initial = await page.evaluate(async () => {
      await caches.open('unrelated')
      const checks = await Promise.all([
        fetch('./account/profile'),
        fetch('./socket.io/?transport=polling'),
        fetch('./api/game'),
        fetch('./manifest.webmanifest?code=example'),
        fetch('./manifest.webmanifest', { headers: { Authorization: 'example' } }),
        fetch('./api/game', { method: 'POST' }),
      ])
      return Promise.all(checks.map((response) => response.text()))
    })
    expect(initial).toEqual(Array(6).fill('private'))
    const files = await page.evaluate(async () => {
      const name = (await caches.keys()).find((k) => k.startsWith('king-oil:'))!
      return (await (await caches.open(name)).keys()).map((k) => k.url)
    })
    expect(files).toContain(host.url + 'index.html')
    expect(files.every((file) => file.startsWith(host.url) && !file.includes('?'))).toBe(true)
    expect(files.join(' ')).not.toMatch(/\/Board-|\/account|\/socket.io|\/api\//)
    host.update()
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const changed = new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }),
      )
      await registration.update()
      await changed
    })
    await expect.poll(() => page.evaluate(() => caches.keys())).toHaveLength(2)
    const names = await page.evaluate(() => caches.keys())
    expect(names).toContain('unrelated')
    expect(names.some((name) => name.includes(':next-'))).toBe(true)
    await context.setOffline(true)
    await page.reload()
    await expect(page).toHaveTitle(/^New King Oil/)
    await expect(page.locator('meta[name="king-oil-offline"]')).toHaveAttribute('content', 'true')
    await page.getByRole('button', { name: /How to play|Read the rulebook/ }).click()
    await expect(page.getByRole('dialog', { name: 'How to play' })).toBeVisible()
    expect(
      await page.evaluate(() =>
        fetch('./api/game').then(
          () => true,
          () => false,
        ),
      ),
    ).toBe(false)
  } finally {
    host.close()
  }
})
