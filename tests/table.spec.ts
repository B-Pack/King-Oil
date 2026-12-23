import { test, expect, type Page } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'

const port = 36821
const origin = 'http://127.0.0.1:' + port
const screenDir = process.env.CAPTURE_DIR || 'test-results/screens'
async function capture(page: Page, name: string) {
  mkdirSync(screenDir, { recursive: true })
  console.log('Capturing', name)
  await page.screenshot({ path: screenDir + '/' + name + '.png', timeout: 42000 })
}
// Optional screenshot mode. Only the TV clock is paused, before the player
// submits anything. Both phones and the server keep real time throughout.
async function captureTurn(tv: Page, actor: Page, other: Page) {
  if (process.env.HOLD_FRAME) {
    const before = await tv.evaluate(() => Date.now())
    await tv.clock.pauseAt(new Date(before + 2000))
    await tv.clock.setSystemTime(new Date())
  }
  await actor.getByTestId('drill').tap()
  await Promise.all(
    [actor, other].map((p) => expect(p.getByRole('dialog', { name: 'Drilling' })).toBeVisible()),
  )
  if (process.env.HOLD_FRAME) {
    await expect(tv.getByText('Drilling', { exact: true })).toBeVisible()
    await tv.clock.fastForward(3220)
    await tv.clock.runFor(48)
  }
}
async function finishFrame(tv: Page) {
  if (!process.env.HOLD_FRAME) return
  await tv.clock.fastForward(2050)
  await tv.clock.setSystemTime(new Date())
  await tv.clock.resume()
}
async function start(db: string) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'apps/server/src/index.ts'], {
    env: { ...process.env, PORT: String(port), HOST: '0.0.0.0', DATABASE_PATH: db, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(() => {
      throw new Error('Could not start test server')
    }),
  ])
  return async () => {
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    await exited
  }
}

test('TV and two isolated controllers settle a drill and recover from browser and server restart', async ({
  browser,
}, info) => {
  if (process.env.REVIEW_ROUNDS) test.setTimeout(400000)
  const db = info.outputPath('test.sqlite')
  let stop = await start(db)
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
  const tv = await browser.newPage({ viewport: { width: 1360, height: 850 } })
  const a = await browser.newPage(phone),
    b = await browser.newPage(phone)
  const errors: string[] = []
  const mobileAssets: string[] = []
  for (const page of [tv, a, b]) {
    page.on('pageerror', (e) => {
      console.error(e.message)
      errors.push(e.message)
    })
    if (page !== tv) page.on('request', (req) => mobileAssets.push(req.url()))
  }
  try {
    if (process.env.HOLD_FRAME) await tv.clock.install()
    await tv.goto(origin)
    const board = tv.locator('.viewport canvas')
    await expect(board).toBeVisible()
    await tv.waitForTimeout(2300)
    await capture(tv, '01-table')
    await tv.getByLabel('Overhead view').click()
    await tv.waitForTimeout(650)
    const guide = (await tv.locator('.viewport').boundingBox())!
    await tv.mouse.click(guide.x + guide.width * 0.31, guide.y + guide.height * 0.32)
    await expect(tv.getByTestId('inspect')).toBeVisible()
    await tv.getByLabel('Reset camera').click()
    await tv.getByText('Host game', { exact: true }).click()
    const code = (await tv.getByTestId('room-code').innerText()).trim()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    const qr = tv.getByAltText('Scan to join')
    const src = await qr.getAttribute('src')
    const png = PNG.sync.read(Buffer.from(src!.split(',')[1], 'base64'))
    const invite = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)
    expect(invite).toBeTruthy()
    const link = new URL(invite!.data)
    expect(link.hash).toBe('#/join/' + code)
    expect(link.search).toBe('')
    // Some CI browsers route private IPv4 through an external proxy. Verify
    // the decoded destination on this host and exercise the identical hash on loopback.
    const local = await fetch(origin + '/health').then((r) => r.json())
    expect(link.origin).toBe(local.lanOrigin || origin)
    const page = await fetch(link)
    expect(page.ok).toBe(true)
    expect(await page.text()).toContain('King Oil')
    await a.goto(process.env.E2E_LOOPBACK === '1' ? origin + link.pathname + link.hash : link.href)
    await expect(a.getByLabel('Room code')).toHaveValue(code)
    await b.goto(origin)
    await b.getByText('Join game', { exact: true }).tap()
    await b.getByLabel('Room code').fill(code.toLowerCase())
    const join = async (p: Page, name: string, colour: string) => {
      await p.getByLabel('Player name').fill(name)
      await p.getByRole('button', { name: colour, exact: true }).tap()
      await p.getByRole('button', { name: 'Join room' }).tap()
      await expect(p.getByTestId('ready')).toBeEnabled()
    }
    await join(a, 'Clara', 'red')
    await join(b, 'Wyatt', 'blue')
    await a.getByTestId('ready').tap()
    await expect(b.getByText('Ready', { exact: true })).toBeVisible()
    await b.getByTestId('ready').tap()
    await expect(tv.getByText('Start game')).toBeEnabled()
    await tv.waitForTimeout(2800)
    await capture(tv, '02-lobby')
    await tv.getByText('Start game').click()
    await a.getByTestId('plot-1').tap()
    await expect(tv.getByTestId('inspect')).toContainText('Plot 1')
    await capture(a, '03-buy')
    await a.getByTestId('buy').tap()
    await expect(a.getByTestId('cash')).toHaveText('$68,000')
    await b.getByTestId('plot-10').tap()
    await b.getByTestId('buy').tap()
    await expect(b.getByTestId('cash')).toHaveText('$70,000')
    await expect(tv.getByTestId('tv-turn')).toHaveText('Clara')
    await tv.getByText('Pause game').click()
    await expect(a.getByRole('alert')).toContainText('paused')
    await tv.getByText('Resume play').click()
    await a.getByTestId('site-1-03').tap()
    await expect(tv.getByTestId('inspect')).toContainText('Site 1-03')
    await a.getByTestId('cancel').tap()
    await expect(tv.getByTestId('inspect')).toHaveCount(0)
    await a.getByTestId('site-1-06').tap()
    await expect(tv.getByTestId('inspect')).toContainText('Site 1-06')
    await a.getByRole('button', { name: 'Rules' }).tap()
    await expect(a.getByRole('dialog', { name: 'How to play' })).toBeVisible()
    await a.getByRole('button', { name: 'Close' }).tap()
    await expect(a.getByTestId('drill')).toBeEnabled()
    await capture(a, '04-phone')
    await capture(tv, '05-preview')
    await captureTurn(tv, a, b)
    await expect(a.getByRole('dialog').getByTestId('last-result')).toBeVisible()
    await expect(tv.getByTestId('tv-result')).toBeVisible()
    await Promise.all([capture(tv, '06-drilling'), capture(a, '07-reveal')])
    await finishFrame(tv)
    await expect(tv.getByTestId('tv-turn')).toHaveText('Wyatt')
    await expect(a.getByRole('dialog')).toHaveCount(0)
    const result = await a.getByTestId('last-result').locator('strong').innerText()
    const count = { 'Dry hole': 0, 'Deep oil': 1, 'Medium oil': 2, 'Shallow oil': 3 }[result.split(' · ')[0]]
    expect(count).toBeDefined()
    await expect(tv.getByTestId('tv-result')).toContainText(count + ' band')
    await expect(b.getByTestId('last-result')).toContainText(count + ' band')
    await expect(b.getByTestId('last-result').locator('strong')).toHaveText(result)
    const cost = Number(result.match(/\$(\d),000/)![1]) * 1000
    expect([2000, 4000, 6000]).toContain(cost)
    const after = '$' + (68000 - cost).toLocaleString('en-US')
    await expect(a.getByTestId('cash')).toHaveText(after)
    await expect(tv.getByTestId('tv-result')).toContainText('$' + cost.toLocaleString('en-US'))
    await capture(tv, '08-settled')
    await a.reload()
    await expect(a.getByTestId('cash')).toHaveText(after)
    await expect(a.getByTestId('last-result').locator('strong')).toHaveText(result)
    await stop()
    stop = async () => {}
    await expect(b.getByRole('alert')).toContainText('Reconnecting')
    stop = await start(db)
    await expect(b.getByRole('alert')).toHaveCount(0)
    await expect(tv.getByText('Reconnecting…')).toHaveCount(0)
    await expect(a.getByRole('alert')).toHaveCount(0)
    await expect(a.getByTestId('cash')).toHaveText(after)
    await expect(b.getByTestId('site-10-01')).toBeVisible()
    await b.getByTestId('site-10-01').tap()
    await captureTurn(tv, b, a)
    await expect(tv.getByTestId('tv-result')).toContainText('10-01')
    await capture(tv, '09-second-drill')
    await finishFrame(tv)
    await expect(tv.getByTestId('tv-turn')).toHaveText('Clara')
    await expect(a.getByTestId('site-1-06')).toHaveCount(0)
    await a.getByTestId('phone-bank').tap()
    await capture(a, '10-bank')
    await a.getByTestId('phone-company').tap()
    await a.getByText('Back to home').tap()
    await a.getByText('Resume ' + code).tap()
    await expect(a.getByTestId('cash')).toHaveText(after)
    await expect(a.getByTestId('site-1-03')).toBeVisible()
    if (process.env.REVIEW_ROUNDS) {
      // Extra unseeded turns for visual review. Use only available phone controls.
      const second = (await tv.getByTestId('tv-result').innerText()).match(/(\d) band/)![1]
      const seen = new Set<string>([String(count), second])
      for (let i = 0; i < 19; i++) {
        const actor = i % 2 ? b : a
        const site = actor.locator('[data-testid^="site-"]').first()
        await site.waitFor()
        const id = (await site.getAttribute('data-testid'))!.slice(5)
        await site.tap()
        await expect(tv.getByTestId('inspect')).toContainText('Site ' + id)
        await captureTurn(tv, actor, i % 2 ? a : b)
        await expect(tv.getByTestId('tv-result')).toContainText('Site ' + id + ' ·')
        const text = await tv.getByTestId('tv-result').innerText()
        const n = text.match(/(\d) band/)![1]
        await expect(actor.getByTestId('last-result').last()).toContainText(n + ' band')
        if (!seen.has(n)) {
          await Promise.all([capture(tv, 'rig-' + n), capture(actor, 'bands-' + n)])
          seen.add(n)
        }
        await finishFrame(tv)
        await expect(tv.getByTestId('tv-turn')).toHaveText(
          i === 18 ? 'Session over' : i % 2 ? 'Clara' : 'Wyatt',
        )
        if (seen.size === 4 || i === 18) {
          await capture(tv, 'developed')
          break
        }
      }
    }
    expect(mobileAssets.some((url) => url.includes('/Board-'))).toBe(false)
    expect(errors).toEqual([])
  } finally {
    await Promise.all([tv.close(), a.close(), b.close()])
    await stop()
  }
})

test('web output excludes private assets and disc implementation', () => {
  const dir = 'apps/web/dist'
  const files = readdirSync(dir, { recursive: true, encoding: 'utf8' })
  expect(files.some((f) => /\.webp|\.zip|King-Oil-Discs|\.sqlite|\.env/.test(f))).toBe(false)
  for (const file of files.filter((f) => f.endsWith('.js'))) {
    expect(
      readFileSync(dir + '/' + file, 'utf8').match(
        /proposal-1|newSettings|Invalid hole or settings|node:crypto/,
      ),
    ).toBeNull()
  }
})
