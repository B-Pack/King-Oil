import { io } from 'socket.io-client'
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import type { Access, Reply } from '../packages/protocol/src/index'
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
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '0.0.0.0',
      DATABASE_PATH: db,
      NODE_ENV: 'test',
      RESEND_API_KEY: '',
      ACCOUNT_EMAIL_FROM: '',
    },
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
    const timeout = setTimeout(() => child.kill('SIGKILL'), 10000)
    try {
      child.kill('SIGTERM')
      const [status, signal] = await exited
      if (signal || status !== 0) throw new Error('Server failed to shut down cleanly.')
    } finally {
      clearTimeout(timeout)
    }
  }
}

test('TV and two isolated controllers settle a drill and recover from browser and server restart', async ({
  browser,
}, info) => {
  test.setTimeout(490000)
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
    const tap = async (p: Page, id: string) => p.getByTestId(id).tap()
    await expect(a.getByTestId('start')).toBeDisabled()
    await expect(b.getByTestId('start')).toHaveCount(0)
    await tap(a, 'ready')
    await expect(b.getByText('Ready', { exact: true })).toBeVisible()
    await tap(b, 'ready')
    await expect(tv.getByText('Start game')).toBeEnabled()
    await expect(a.getByTestId('start')).toBeEnabled()
    await capture(tv, '02-lobby')
    await capture(a, '02-first-player')
    await tap(a, 'start')
    await expect(tv.getByTestId('draw-order')).toBeVisible()
    await expect(tv.getByTestId('first-buyer')).toHaveText(/buys first/)
    const winner = (await tv.getByTestId('first-buyer').textContent())!
    const first = winner.includes('Clara') ? a : b,
      second = first === a ? b : a
    await expect(first.getByTestId('first-buyer')).toHaveText(winner)
    await expect(second.getByTestId('first-buyer')).toHaveText(winner)
    const verifyHold = async (actor: Page, other: Page) => {
      await expect(actor.getByTestId('continue')).toBeEnabled()
      await expect(other.getByTestId('continue')).toHaveCount(0)
      await expect(tv.getByTestId('tv-hold')).toBeVisible()
      await expect(tv.getByRole('button', { name: 'Continue' })).toHaveCount(0)
    }
    await verifyHold(first, second)
    await capture(tv, '03-spinner')
    await capture(first, '03-winner')
    await tap(first, 'continue')
    for (const p of [first, second]) {
      const plot = p === a ? '1' : '10'
      await tap(p, 'plot-' + plot)
      await expect(tv.getByTestId('inspect')).toContainText('Plot ' + plot)
      if (p === a) await capture(p, '04-land')
      await tap(p, 'buy')
      await expect(p.getByTestId('cash')).toHaveText(p === a ? '$68,000' : '$70,000')
      await verifyHold(p, p === a ? b : a)
      await tap(p, 'continue')
    }
    await expect(tv.getByTestId('tv-turn')).toHaveText('Clara')
    await expect(a.getByTestId('draw')).toBeEnabled()
    await tv.getByText('Pause game').click()
    await expect(a.getByRole('alert')).toContainText('paused')
    await tv.getByText('Resume play').click()
    // The deck is random. Fire replaces an opening turn, so play through it.
    let actor = a,
      other = b
    for (let i = 0; i < 3; i++) {
      await tap(actor, 'draw')
      await verifyHold(actor, other)
      await expect(actor.getByTestId('wildcat-card')).toBeVisible()
      await capture(tv, '05-wildcat')
      await capture(actor, '05-card')
      const fire = (await actor.getByTestId('wildcat-card').innerText()).toLowerCase().includes('fire')
      await tap(actor, 'continue')
      if (!fire) break
      await tap(actor, 'end')
      ;[actor, other] = [other, actor]
    }
    await capture(actor, '06-declare')
    await tap(actor, 'declare-1')
    const plot = actor === a ? '1' : '10'
    const id = plot + '-06'
    await tap(actor, 'site-' + plot + '-03')
    await expect(tv.getByTestId('inspect')).toContainText('Site ' + plot + '-03')
    await tap(actor, 'cancel')
    await expect(tv.getByTestId('inspect')).toHaveCount(0)
    await tap(actor, 'site-' + id)
    await expect(tv.getByTestId('inspect')).toContainText('Site ' + id)
    await actor.getByRole('button', { name: 'Rules' }).tap()
    await expect(actor.getByRole('dialog', { name: 'How to play' })).toBeVisible()
    await actor.getByLabel('Search rules').fill('pipelines')
    await actor.getByText('6 · Pipelines', { exact: true }).tap()
    await capture(actor, '07-book')
    await actor.getByRole('button', { name: 'Close', exact: true }).tap()
    await expect(actor.getByTestId('drill')).toBeEnabled()
    await capture(actor, '08-controller')
    await capture(tv, '08-preview')
    const balance = async () => Number((await actor.getByTestId('cash').innerText()).replace(/[^0-9]/g, ''))
    const before = await balance()
    await captureTurn(tv, actor, other)
    await expect(tv.getByTestId('tv-result')).toBeVisible()
    await capture(tv, '09-rig')
    await finishFrame(tv)
    await verifyHold(actor, other)
    await expect(actor.getByRole('dialog')).toHaveCount(0)
    await actor.waitForTimeout(1600)
    await verifyHold(actor, other)
    await expect(tv.getByTestId('tv-turn')).toHaveText(actor === a ? 'Clara' : 'Wyatt')
    await expect(other.getByTestId('draw')).toHaveCount(0)
    const result = await actor.getByTestId('last-result').locator('strong').innerText()
    const count = { 'Dry hole': 0, 'Deep oil': 1, 'Medium oil': 2, 'Shallow oil': 3 }[result.split(' · ')[0]]
    expect(count).toBeDefined()
    await expect(tv.getByTestId('tv-result')).toContainText(count + ' band')
    await expect(other.getByTestId('last-result')).toContainText(count + ' band')
    const cost = Number(result.match(/\$(\d),000/)![1]) * 1000
    expect(await balance()).toBe(before - cost)
    await expect(tv.getByTestId('tv-result')).toContainText('$' + cost.toLocaleString('en-US'))
    await capture(tv, '10-waiting')
    await capture(actor, '10-continue')
    await capture(other, '10-other-player')
    // Do not acknowledge the drill until BOTH a phone refresh and a Node restart.
    await actor.reload()
    await verifyHold(actor, other)
    await stop()
    stop = async () => {}
    await expect(other.getByRole('alert')).toContainText('Reconnecting')
    stop = await start(db)
    await expect(other.getByRole('alert')).toHaveCount(0)
    await expect(tv.getByText('Reconnecting…')).toHaveCount(0)
    await verifyHold(actor, other)
    expect(await balance()).toBe(before - cost)
    await expect(actor.getByTestId('last-result').locator('strong')).toHaveText(result)
    await tap(actor, 'continue')
    await tap(actor, 'end')
    await expect(other.getByTestId('draw')).toBeEnabled()
    await expect(tv.getByTestId('tv-turn')).toHaveText(actor === a ? 'Wyatt' : 'Clara')
    await tap(actor, 'phone-bank')
    await capture(actor, '11-bank')
    await capture(tv, '11-next')
    await tap(actor, 'phone-company')
    await actor.getByText('Back to home').tap()
    await actor.getByText('Resume ' + code).tap()
    await expect(actor.getByTestId('cash')).toBeVisible()
    expect(await balance()).toBe(before - cost)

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

// The two isolated fixture rooms below deliberately start late in a game.
// Only the test runner touches this temporary SQLite file. No server backdoor.
test('live auction alerts over phone rules and an interactive postgame report', async ({ browser }, info) => {
  const db = info.outputPath('auction.sqlite')
  const stop = await start(db)
  const sockets: ReturnType<typeof io>[] = []
  async function access(request: Access) {
    const s = io(origin, { forceNew: true, transports: ['websocket'] })
    sockets.push(s)
    const reply: Reply = await s.timeout(10000).emitWithAck('access', request)
    if (!reply.ok || !reply.snapshot || !reply.token) throw Error('Unable to seed room')
    return { token: reply.token, seatId: reply.seatId ?? null, code: reply.snapshot.code }
  }
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const spectator = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    reducedMotion: 'reduce',
  })
  const errors: string[] = []
  for (const p of [phone, spectator]) p.on('pageerror', (e) => errors.push(e.message))
  const open = async (page: Page, session: Awaited<ReturnType<typeof access>>) => {
    await page.addInitScript((s) => localStorage.setItem('king-oil:seat', JSON.stringify(s)), session)
    await page.goto(origin + '/#/room/' + session.code)
  }
  try {
    const host = await access({ type: 'create', publicCash: false })
    const { code } = host
    const a = await access({ type: 'join', code, name: 'Clara', colour: 'red' })
    const b = await access({ type: 'join', code, name: 'Wyatt', colour: 'blue' })
    const c = await access({ type: 'join', code, name: 'Harper', colour: 'yellow' })
    const end = await access({ type: 'create', publicCash: true })
    const completed = JSON.parse(
      execFileSync(
        process.execPath,
        [
          '--import',
          'tsx',
          '--input-type=module',
          '-e',
          "import {playthrough} from './tests/playthrough.ts'; process.stdout.write(JSON.stringify(playthrough(4,true,3,true)))",
        ],
        { maxBuffer: 10_000_000, encoding: 'utf8' },
      ),
    )
    const sql = new DatabaseSync(db)
    const current = JSON.parse(
      String(sql.prepare('select snapshot from rooms where code=?').get(code)!.snapshot),
    )
    current.seats[0].plots = [1]
    current.seats[1].plots = [2]
    Object.assign(current.seats[2], { plots: [6, 3], cash: 0, eliminated: true })
    current.bank += 80000
    current.phase = 'auction'
    current.turn = 19
    current.nextTurn = a.seatId
    current.auction = {
      lots: [6, 3],
      index: 0,
      bid: 0,
      leader: null,
      passed: [],
      pausedAt: null,
      bidder: a.seatId,
      bankrupt: c.seatId,
      deadline: Date.now() + 15000,
    }
    const set = sql.prepare('update rooms set snapshot=? where code=?')
    set.run(JSON.stringify(current), code)
    set.run(JSON.stringify({ ...completed, code: end.code }), end.code)
    sql.close()
    expect(c.seatId).toBeTruthy()
    expect(b.seatId).toBeTruthy()
    await open(phone, a)
    await expect(phone.getByTestId('bid')).toHaveText('Bid $500')
    await expect(phone.getByTestId('bankruptcy-notice')).toContainText('Harper went bankrupt')
    await expect(phone.getByTestId('auction-bidder')).toHaveText('Your turn to bid')
    await expect(phone.getByTestId('lot-progress')).toContainText('Next plot 3')
    await expect(phone.getByText(/If you win at/)).toContainText('$79,500')
    await capture(phone, 'fixture-12-auction')
    await phone.getByRole('button', { name: 'Rules' }).tap()
    const alert = phone.getByRole('button', { name: /Return to auction/ })
    await expect(alert).toContainText('Plot 6')
    await capture(phone, 'fixture-13-rules')
    await alert.tap()
    await phone.getByTestId('bid').tap()
    await expect(phone.getByTestId('bid')).toBeDisabled()
    await expect(phone.getByTestId('auction-bidder')).toHaveText('Wyatt is bidding')
    await open(spectator, end)
    const report = spectator.getByRole('dialog', { name: 'Game report' })
    await expect(report).toBeVisible()
    await expect(report.locator('figure')).toHaveCount(3)
    await expect(report.getByRole('slider')).toBeVisible()
    await capture(spectator, 'fixture-14-report')
    await expect(report.getByText(/Game time ·/)).toBeVisible()
    await expect(report.getByText(/Turn time ·/)).toHaveCount(4)
    await report.getByRole('button', { name: 'Expand Cash held' }).click()
    const detail = spectator.getByRole('dialog', { name: 'Cash held detail' })
    await detail.getByLabel('Company').selectOption({ label: 'Clara' })
    await detail.getByLabel('Jump to').selectOption('2')
    await expect(detail.locator('.chart-values > div')).toHaveCount(1)
    await expect(detail.locator('.chart-values')).toContainText('Clara')
    await detail.getByRole('button', { name: 'Back to charts' }).click()
    await expect(detail).toHaveCount(0)
    await report.getByTestId('report-replay').click()
    const replay = report.getByTestId('replay-step')
    await expect(replay).toHaveValue('0')
    const map = report.getByTestId('replay-map')
    await expect(map).toBeVisible()
    const empty = await map.innerHTML()
    await report.getByRole('button', { name: 'Next action' }).click()
    await expect(replay).toHaveValue('1')
    expect(await map.innerHTML()).not.toEqual(empty)
    await report.getByLabel('Jump to turn').selectOption('2')
    await report.getByTestId('replay-play').click()
    await expect(report.getByTestId('replay-play')).toHaveText('Pause')
    const startStep = await replay.inputValue()
    await expect(replay).not.toHaveValue(startStep)
    await report.getByTestId('replay-play').click()
    await replay.press('End')
    await expect(report.getByTestId('replay-play')).toHaveText('Play again')
    await capture(spectator, 'm7-replay')
    await replay.press('Home')
    await expect(replay).toHaveValue('0')
    expect(await map.innerHTML()).toEqual(empty)
    await report.getByTestId('replay-exit').click()
    await report.getByRole('button', { name: 'Drilling & value' }).click()
    await expect(report.getByRole('img', { name: /Net worth by turn/ })).toBeVisible()
    await report.getByRole('button', { name: 'Expand Drilling results' }).click()
    const drilling = spectator.getByRole('dialog', { name: 'Drilling results detail' })
    await drilling.getByLabel('Company').selectOption({ label: 'Wyatt' })
    await expect(drilling.locator('.drill-row')).toHaveCount(1)
    await spectator.keyboard.press('Escape')
    await expect(drilling).toHaveCount(0)
    const bars = report.locator('.drill-bar')
    await expect(bars).toHaveCount(4)
    await expect(bars.first()).toHaveAttribute(
      'aria-label',
      /Clara · Shallow [0-9]+, Medium [0-9]+, Deep [0-9]+, Dry [0-9]+/,
    )
    await capture(spectator, 'fixture-14-details')
    await report.getByRole('slider').press('Home')
    await expect(report.locator('.drill-row b')).toHaveText(['0', '0', '0', '0'])
    await report.getByRole('slider').press('End')
    await report.getByRole('button', { name: /Clara/ }).click()
    await expect(bars).toHaveCount(3)
    await report.getByRole('button', { name: 'Previous action' }).click()
    await report.getByRole('button', { name: 'Table', exact: true }).click()
    await expect(report.getByText('Every action in settlement order')).toBeVisible()
    await report.getByRole('button', { name: 'Close', exact: true }).click()
    await expect(report).toHaveCount(0)
    await spectator.waitForTimeout(1400)
    await capture(spectator, 'fixture-15-final-board')
    expect(errors).toEqual([])
  } finally {
    for (const s of sockets) s.disconnect()
    await Promise.all([phone.close(), spectator.close()])
    await stop()
  }
})

test('solo game on desktop with three difficulties waits for the human, plays the computers and resumes', async ({
  page,
}, info) => {
  test.setTimeout(360000)
  const stop = await start(info.outputPath('solo.sqlite'))
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const id = (name: string) => page.getByTestId(name)
  try {
    await page.setViewportSize({ width: 1360, height: 850 })
    await page.goto(origin)
    await id('play-solo').click({ timeout: 45000 })
    await expect(id('bot-count-1')).toHaveAttribute('aria-pressed', 'true')
    await page.getByLabel('Player name').fill('Clara')
    await page.getByLabel('Company name').fill('Prairie Oil')
    await id('bot-count-3').click()
    await id('solo-difficulty-1').selectOption('easy')
    await expect(id('solo-difficulty-2')).toHaveValue('medium')
    await id('solo-difficulty-3').selectOption('hard')
    await expect(id('solo-personality-1')).toHaveValue('classic')
    await id('solo-personality-1').selectOption('conservative')
    await id('solo-personality-2').selectOption('aggressive')
    await id('solo-personality-3').selectOption('strategic')
    await expect(id('solo-difficulty-3')).toHaveValue('hard')
    await id('solo-speed').selectOption('fast')
    await expect(page.locator('.viewport canvas')).toBeVisible()
    await page.waitForTimeout(1400)
    await capture(page, 'solo-setup')
    await id('start-solo').click()
    await expect(id('phone-solo-speed')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.viewport canvas')).toBeVisible()
    // A computer may have won the draw. Wait for our actual first decision.
    const lot = page.locator('[data-testid^="plot-"]').first()
    await expect(lot.or(id('continue')).first()).toBeVisible({ timeout: 40000 })
    if (await id('continue').isVisible()) await id('continue').click()
    await lot.click()
    await expect(id('inspect')).toContainText('Plot')
    await expect(id('buy')).toBeEnabled()
    await capture(page, 'solo-land')
    await id('buy').click()
    await expect(id('continue')).toBeEnabled()
    const balance = await id('cash').innerText()
    expect(balance).not.toBe('$80,000')
    await page.reload()
    await expect(id('continue')).toBeEnabled({ timeout: 45000 })
    await expect(id('cash')).toHaveText(balance)
    await page.waitForTimeout(1800)
    await expect(id('continue')).toBeEnabled()
    await id('continue').click()
    // The highest unique purchase wins. Computers may take complete turns before us.
    await expect(id('draw')).toBeEnabled({ timeout: 85000 })
    await id('draw').click()
    await expect(id('continue')).toBeEnabled()
    await capture(page, 'solo-card')
    await id('continue').click()
    await expect(id('declare-1').or(id('end'))).toBeVisible()
    if (await id('declare-1').isVisible()) {
      await id('declare-1').click()
      await page.locator('[data-testid^="site-"]').first().click()
      await id('drill').click()
      await expect(id('continue')).toBeEnabled()
      await id('continue').click()
    }
    await id('end').click()
    await expect(id('computer-turn')).toBeVisible()
    await expect(id('continue')).toHaveCount(0)
    await id('solo-pause').click()
    await expect(id('solo-pause')).toHaveAccessibleName('Resume play')
    await id('phone-solo-speed').click()
    await expect(id('phone-solo-speed')).toHaveAttribute('aria-pressed', 'false')
    await capture(page, 'solo-computer')
    await id('solo-pause').click()
    await expect(id('solo-pause')).toHaveAccessibleName('Pause game')
    expect(errors).toEqual([])
  } finally {
    await page.close()
    await stop()
  }
})

test('solo phone switches between touch controls and the interactive 3D board', async ({ browser }, info) => {
  const stop = await start(info.outputPath('pocket.sqlite'))
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const id = (name: string) => page.getByTestId(name)
  try {
    await page.goto(origin + '/#/solo')
    await expect(id('solo-difficulty-1')).toHaveValue('medium')
    await id('solo-difficulty-1').selectOption('easy')
    await capture(page, 'solo-phone-setup')
    await id('start-solo').tap()
    await id('solo-pause').tap()
    await expect(id('solo-pause')).toHaveAccessibleName('Resume play')
    await id('phone-solo-speed').tap()
    await expect(id('phone-solo-speed')).toHaveAttribute('aria-pressed', 'true')
    await id('solo-board').tap()
    await expect(page.locator('.viewport canvas')).toBeVisible()
    await page.getByLabel('Overhead view').tap({ timeout: 45000 })
    await page.waitForTimeout(1500)
    await capture(page, 'solo-phone-board')
    await id('back-to-controls').tap()
    await expect(id('solo-pause')).toHaveAccessibleName('Resume play')
    await id('solo-pause').tap()
    const lot = page.locator('[data-testid^="plot-"]').first()
    await expect(lot.or(id('continue')).first()).toBeVisible()
    if (await id('continue').isVisible()) await id('continue').tap()
    await lot.tap()
    await expect(id('buy')).toBeEnabled()
    await capture(page, 'solo-phone-land')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  } finally {
    await page.close()
    await stop()
  }
})

test('mixed games allow the first human to start after computers join the host table', async ({
  browser,
}, info) => {
  const stop = await start(info.outputPath('mixed.sqlite'))
  const tv = await browser.newPage({ viewport: { width: 1360, height: 850 } })
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
  const a = await browser.newPage(phone),
    b = await browser.newPage(phone)
  try {
    await tv.goto(origin)
    await expect(tv.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await tv.getByText('Host game', { exact: true }).click({ timeout: 45000 })
    const code = (await tv.getByTestId('room-code').innerText()).trim()
    const add = tv.getByTestId('add-bot'),
      levels = tv.getByTestId('bot-difficulty')
    await add.click()
    await expect(levels).toHaveCount(1)
    await levels.first().selectOption('hard')
    const style = tv.getByTestId('bot-personality').first()
    await style.selectOption('strategic')
    await expect(style).toHaveValue('strategic')
    await expect(levels.first()).toHaveValue('hard')
    await add.click()
    await expect(levels).toHaveCount(2)
    await tv.locator('.roster .remove').last().click()
    await expect(levels).toHaveCount(1)
    await add.click()
    await expect(levels).toHaveCount(2)
    await levels.last().selectOption('easy')
    await tv.getByTestId('bot-speed').selectOption('fast')
    for (const [p, name, colour] of [
      [a, 'Clara', 'red'],
      [b, 'Wyatt', 'blue'],
    ] as const) {
      await p.goto(origin + '/#/join/' + code)
      await p.getByLabel('Player name').fill(name)
      await p.getByRole('button', { name: colour, exact: true }).tap()
      await p.getByRole('button', { name: 'Join room' }).tap()
      await p.getByTestId('ready').tap()
    }
    await expect(add).toHaveCount(0)
    await expect(levels.first()).toHaveValue('hard')
    await expect(levels.last()).toHaveValue('easy')
    await expect(b.getByTestId('start')).toHaveCount(0)
    await expect(a.getByTestId('start')).toBeEnabled()
    await tv.getByTestId('drilling-level').selectOption('medium')
    await expect(a.getByTestId('drill-odds')).toContainText('51.7%')
    // The host checkbox reflects the committed socket snapshot. Playwright's
    // check() asserts synchronously, before that response can arrive.
    const inactivity = tv.getByTestId('idle-option')
    await expect(inactivity).not.toBeChecked()
    await inactivity.click()
    await expect(inactivity).toBeChecked()
    await capture(tv, 'mixed-lobby')
    await capture(a, 'mixed-phone')
    await a.getByTestId('start').tap()
    for (const p of [a, b]) {
      await expect(p.getByTestId('active-player')).toHaveAttribute('data-phase', 'land')
    }
    await expect(tv.getByTestId('bot-speed')).toHaveValue('fast')
    // The spinner replaces the TV roster until the winning seat confirms.
    // A computer acknowledges its own draw. A human must tap Continue.
    const badges = tv.locator('.roster .bot-level')
    const winner = await Promise.race([
      badges
        .first()
        .waitFor()
        .then(() => null),
      ...[a, b].map(async (p) => {
        const button = p.getByTestId('continue')
        await button.waitFor()
        return button
      }),
    ])
    if (winner) {
      const current = winner.page()
      const helper = current === a ? b : a
      await expect(current.getByRole('button', { name: 'Pause game' })).toHaveCount(0)
      await expect(current.getByRole('button', { name: 'Pause timer' })).toHaveCount(0)
      await helper.getByRole('button', { name: 'Pause timer' }).tap()
      await expect(current.getByTestId('idle-timer')).toContainText('Paused')
      await helper.getByRole('button', { name: 'Resume timer' }).tap()
      await expect(current.getByTestId('idle-timer')).not.toContainText('Paused')
      await winner.tap()
    }
    await expect(badges).toHaveCount(2)
    await expect(levels).toHaveCount(0)
  } finally {
    await Promise.all([tv.close(), a.close(), b.close()])
    await stop()
  }
})

// Seed only the browser test's disposable SQLite database. The web build and
// server deliberately have no API for forcing draws, wells or player balances.
async function mobileSave(page: Page, path: string, phase: 'drill' | 'fine' | 'end' | 'draw') {
  const socket = io(origin, { transports: ['websocket'], reconnection: false })
  const result: Reply = await socket.timeout(6000).emitWithAck('access', {
    type: 'solo',
    name: 'Clara',
    company: 'Prairie Oil',
    bots: ['hard'],
    drilling: 'easy',
    publicCash: false,
    colour: 'red',
  })
  if (!result.ok || !result.snapshot || !result.seatId || !result.token)
    throw Error('Solo fixture not created.')
  const { code } = result.snapshot
  socket.disconnect()
  const db = new DatabaseSync(path)
  try {
    const game = JSON.parse(String(db.prepare('select snapshot from rooms where code=?').get(code)!.snapshot))
    const [person, computer] = game.seats
    person.plots = phase === 'fine' ? [] : [1, 2]
    computer.plots = [3]
    game.turn = 8
    game.active = person.id
    game.phase = phase
    game.hold = null
    game.remaining = phase === 'drill' ? 2 : 0
    game.card = { kind: 'royalty', rate: 3000, max: 2, purchase: false }
    game.deck = [{ kind: 'depletion', max: 1, rate: 500, purchase: false }, game.card]
    game.cursor = 0
    game.activity = []
    if (phase === 'draw') {
      game.deck = [game.card]
      person.cash += game.bank - 500
      game.bank = 500
      game.strikes = [{ siteId: '1-01', seatId: person.id, at: 1, outcome: 'shallow', cost: 2000 }]
    }
    db.prepare('update rooms set snapshot=? where code=?').run(JSON.stringify(game), code)
  } finally {
    db.close()
  }
  await page.addInitScript((session) => localStorage.setItem('king-oil:seat', JSON.stringify(session)), {
    code,
    seatId: result.seatId,
    token: result.token,
  })
  await page.goto(origin + '/#/room/' + code)
  await expect(page.getByTestId('active-player')).toHaveAttribute('data-phase', phase)
  return code
}
const pocket = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce' as const,
}

test('mobile 3D stays playable for drilling and cards with a remembered plot and full recap', async ({
  browser,
}, info) => {
  const db = info.outputPath('integrated.sqlite')
  const stop = await start(db)
  const p = await browser.newPage(pocket)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const id = (name: string) => p.getByTestId(name)
  try {
    await mobileSave(p, db, 'drill')
    await expect(id('drill-odds')).toContainText('57.7%')
    await id('drill-plot').selectOption('2')
    await id('site-2-01').tap()
    await id('drill').tap()
    await id('continue').tap()
    await expect(id('drill-plot')).toHaveValue('2')
    await id('solo-board').tap()
    await expect(p.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await p.getByLabel('Next choice').tap({ timeout: 45000 })
    await expect(id('drill')).toBeEnabled()
    await capture(p, 'm4-phone-board')
    await id('drill').tap()
    await id('continue').tap()
    await expect(id('turn-summary')).toContainText('2-01')
    await expect(id('turn-summary')).toContainText('2-02')
    await expect(id('turn-summary')).toContainText('Paid')
    await expect(id('back-to-controls')).toBeVisible()
    await id('end').tap()
    await expect(id('active-player')).toContainText('Tex')
    await id('skip-bots').tap()
    await expect(id('draw')).toBeEnabled()
    await id('draw').tap()
    await expect(id('wildcat-card')).toBeVisible()
    await expect(id('continue')).toBeEnabled()
    await expect(id('back-to-controls')).toBeVisible()
    await capture(p, 'm4-card-board')
    await id('back-to-controls').tap()
    await id('phone-properties').tap()
    await id('inspect-plot-2').tap()
    await expect(p.getByText('Site 2-01', { exact: true })).toBeVisible()
    await capture(p, 'm4-property-detail')
    const plotMap = p.getByRole('group', { name: 'Drill sites' })
    const initial = await plotMap.getAttribute('viewBox')
    await p.getByRole('button', { name: 'Zoom map in' }).tap()
    const zoomed = await plotMap.getAttribute('viewBox')
    expect(zoomed).not.toEqual(initial)
    await id('all-plots').tap()
    await id('inspect-plot-2').tap()
    await expect(plotMap).toHaveAttribute('viewBox', zoomed!)
    await p.getByRole('button', { name: 'Reset map zoom' }).tap()
    await expect(plotMap).toHaveAttribute('viewBox', initial!)
    await id('all-plots').tap()
    await expect(id('inspect-plot-2')).toBeVisible()
    await p.getByLabel('Settings', { exact: true }).tap()
    await p.getByText('Display & accessibility', { exact: true }).tap()
    for (const name of ['Larger text', 'Larger, high-contrast colours']) {
      const control = p.getByRole('switch', { name })
      await control.tap()
      await expect(control).toBeChecked()
    }
    await expect(p.locator('html')).toHaveAttribute('data-large-text', '')
    await expect(p.locator('html')).toHaveAttribute('data-strong-colours', '')
    expect(errors).toEqual([])
  } finally {
    await p.close()
    await stop()
  }
})

test('reviewing the bank shields the player from other turns and supports catch-up, history and returning', async ({
  browser,
}, info) => {
  const db = info.outputPath('review.sqlite')
  const stop = await start(db)
  const p = await browser.newPage({ ...pocket, reducedMotion: 'no-preference' })
  const id = (name: string) => p.getByTestId(name)
  try {
    await mobileSave(p, db, 'end')
    await id('end').tap()
    await id('phone-bank').tap()
    await expect(id('active-player')).toContainText('Tex')
    await expect(id('computer-turn')).toBeVisible()
    await expect(id('phone-bank')).toHaveAttribute('aria-current', 'page')
    await expect(id('active-player')).toHaveAttribute('data-phase', 'drill')
    await p.waitForTimeout(1300)
    await expect(p.getByRole('dialog', { name: 'Drilling' })).toHaveCount(0)
    await capture(p, 'm4-pinned-bank')
    await id('skip-bots').tap()
    await expect(id('return-action')).toContainText('Your turn')
    await expect(id('phone-bank')).toHaveAttribute('aria-current', 'page')
    await expect(id('draw')).toHaveCount(0)
    await capture(p, 'skip-bank')
    await id('review-skip').tap()
    await expect(p.getByLabel('Turns to review')).toHaveValue('skipped')
    await expect(id('activity-log')).toContainText('Tex')
    await expect(id('activity-log').getByRole('button', { name: /Well / }).first()).toBeVisible()
    await id('close-history').tap()
    await expect(id('phone-bank')).toHaveAttribute('aria-current', 'page')
    await expect(id('return-action')).toContainText('Your turn')
    await id('turn-history').tap()
    await expect(id('activity-log')).toContainText('Tex')
    await expect(id('activity-log')).toContainText('depletion')
    await expect(id('activity-log')).toContainText('found')
    await capture(p, 'm4-recap')
    await id('close-history').tap()
    await id('return-action').tap()
    await expect(id('draw')).toBeEnabled()
  } finally {
    await p.close()
    await stop()
  }
})

test('an explicit fine precedes the charge and still requires human acknowledgement', async ({
  browser,
}, info) => {
  const db = info.outputPath('fine.sqlite')
  const stop = await start(db)
  const p = await browser.newPage(pocket)
  const id = (name: string) => p.getByTestId(name)
  try {
    await mobileSave(p, db, 'fine')
    await expect(id('cash')).toHaveText('$80,000')
    await expect(id('pay-fine')).toBeEnabled()
    await expect(p.getByRole('alert')).toContainText('at least one well')
    await capture(p, 'm4-fine')
    await id('pay-fine').tap()
    await expect(id('cash')).toHaveText('$70,000')
    await id('continue').tap()
    await expect(id('end')).toBeEnabled()
  } finally {
    await p.close()
    await stop()
  }
})

test('signing in during play keeps a finished game in history and removes the resume invitation', async ({
  browser,
}, info) => {
  const db = info.outputPath('history.sqlite')
  const stop = await start(db)
  const p = await browser.newPage(pocket)
  const id = (name: string) => p.getByTestId(name)
  try {
    const code = await mobileSave(p, db, 'draw')
    await p.getByLabel('Settings', { exact: true }).tap()
    const release = await p.locator('meta[name="king-oil-version"]').getAttribute('content')
    expect(release).toBeTruthy()
    await expect(id('frontend-version')).toHaveText('Frontend v' + release)
    await expect(id('server-version')).toHaveText('Server v' + release)
    await p.route('**/version', (route) => route.fulfill({ json: { version: '0.0.1' } }))
    await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).tap()
    await p.getByLabel('Settings', { exact: true }).tap()
    await expect(id('server-version')).toHaveText('Server v0.0.1')
    await expect(p.getByText(/Versions differ/)).toBeVisible()
    await p.unroute('**/version')
    await p.getByRole('button', { name: 'Check server again' }).tap()
    await expect(id('server-version')).toHaveText('Server v' + release)
    await id('account-open').tap()
    await id('account-register').tap()
    await id('account-email').fill('solo@example.com')
    await id('account-password').fill('Disposable only test ' + code)
    await id('account-submit').tap()
    await expect(id('account-history')).toBeVisible()
    await p.getByRole('button', { name: 'Done', exact: true }).tap()
    await id('draw').tap()
    await id('continue').tap()
    await expect(p.getByRole('dialog', { name: 'Game report' })).toBeVisible()
    await expect(p.locator('.score-grid')).toContainText('1st')
    await expect(p.locator('.score-grid')).toContainText('2nd')
    await expect(id('awards')).toContainText('Cash King')
    await capture(p, 'm4-standings')
    if(process.env.CAPTURE_DIR) {
      await id('awards').scrollIntoViewIfNeeded()
      await capture(p,'awards')
    }
    await expect.poll(() => p.evaluate(() => localStorage.getItem('king-oil:seat'))).toBeNull()
    await id('report-lobby').tap()
    await expect(id('play-solo')).toBeVisible()
    await expect(p.getByText('Resume ' + code)).toHaveCount(0)
    await id('account-open').tap()
    await expect(id('account-game')).toContainText('Clara')
    await expect(id('account-game')).toContainText('1st')
    await id('account-game').locator('summary').tap()
    await capture(p, 'm4-history')
    await id('account-replay').tap()
    await expect(id('replay-map')).toBeVisible()
    await p.getByRole('button', { name: 'Next action' }).tap()
    await expect(id('replay-step')).toHaveValue('1')
    await capture(p, 'm7-account-replay')
    await id('replay-exit').tap()
    await id('tab-Friends').tap()
    await id('social-scores').tap()
    await expect(id('stats-coverage')).toContainText('1 of 1')
    await expect(p.getByText('Drilling success', { exact: true })).toBeVisible()
    await capture(p, 'm7-stats')
    await id('account-logout').tap()
    await expect(id('account-password')).toBeVisible()
  } finally {
    await p.close()
    await stop()
  }
})

async function signIn(p: Page, name: string, create = true) {
  await p.goto(origin)
  await p.getByTestId('account-open').tap()
  if (create) await p.getByTestId('account-register').tap()
  await p.getByTestId('account-email').fill(name + '@example.com')
  await p.getByTestId('account-password').fill('Private test only ' + name)
  await p.getByTestId('account-submit').tap()
  await expect(p.getByTestId('account-history')).toBeVisible()
}

test('profiles, friends and invitations link an active player to a new device', async ({ browser }, info) => {
  const stop = await start(info.outputPath('social.sqlite'))
  const [a, b, other] = await Promise.all([1, 2, 3].map(() => browser.newPage(pocket)))
  const host = io(origin, { transports: ['websocket'], reconnection: false })
  const errors: string[] = []
  for (const p of [a, b, other]) p.on('pageerror', (e) => errors.push(e.message))
  const done = (p: Page) => p.getByRole('button', { name: 'Done', exact: true }).tap()
  try {
    const tv: Reply = await host.timeout(8000).emitWithAck('access', { type: 'create', publicCash: false })
    if (!tv.ok || !tv.snapshot) throw new Error('Host creation failed.')
    const code = tv.snapshot.code
    await signIn(a, 'rowan')
    await a.getByTestId('tab-Friends').tap()
    await a.getByTestId('social-profile').tap()
    await a.getByTestId('profile-nickname').fill('Rowan')
    await a.getByTestId('profile-company').fill('Prairie Oil')
    await a.getByRole('button', { name: 'sun logo' }).tap()
    await a.getByTestId('profile-leaderboard').check()
    await a.getByTestId('profile-presence').check()
    await capture(a, 'profile')
    await a.getByTestId('profile-save').tap()
    const friendCode = await a.getByTestId('friend-code').innerText()
    await signIn(b, 'clara')
    await b.getByTestId('tab-Friends').tap()
    await b.getByTestId('friend-input').fill(friendCode)
    await b.getByTestId('friend-request').tap()
    await expect(b.getByText('Friend request sent.')).toBeVisible()
    await a.getByTestId('friends-refresh').tap()
    await a.getByTestId('friend-accept').tap()
    await a.getByTestId('available').tap()
    await expect(a.getByTestId('available')).toBeChecked()
    await b.getByTestId('friends-refresh').tap()
    await expect(b.locator('.so-status')).toHaveText('Ready to play')
    await capture(b, 'ready-to-play')
    await expect(a.getByText('Manage', { exact: true })).toBeVisible()
    await done(a)
    await a.goto(origin + '/#/join/' + code)
    await expect(a.getByLabel('Player name')).toHaveValue('Rowan')
    await expect(a.getByLabel('Company name')).toHaveValue('Prairie Oil')
    await expect(a.getByRole('button', { name: 'sun logo' })).toHaveAttribute('aria-pressed', 'true')
    await a.getByRole('button', { name: 'Join room' }).tap()
    await a.getByTestId('ready').tap()
    await a.getByLabel('Settings', { exact: true }).tap()
    await a.getByTestId('account-open').tap()
    await a.getByTestId('tab-Friends').tap()
    await a.getByTestId('friend-invite').tap()
    await expect(a.getByText('Cancel invite')).toBeVisible()
    await b.getByTestId('friends-refresh').tap()
    await expect(b.getByTestId('friend-join')).toBeVisible()
    await capture(b, 'friend-invitation')
    await b.getByTestId('friend-join').tap()
    await expect(b.getByLabel('Room code')).toHaveValue(code)
    await b.getByLabel('Player name').fill('Clara')
    await b.getByLabel('blue', { exact: true }).tap()
    await b.getByRole('button', { name: 'Join room' }).tap()
    await b.getByTestId('ready').tap()
    await a.getByTestId('social-scores').tap()
    await expect(a.getByTestId('account-history')).toContainText(/Wins/i)
    await capture(a, 'leaderboard')
    await done(a)
    await a.getByTestId('start').tap()
    await expect(a.getByTestId('active-player')).toHaveAttribute('data-phase', 'land')
    await signIn(other, 'rowan', false)
    await other.getByTestId('move-seat').tap()
    await capture(other, 'transfer')
    await other.getByTestId('confirm-transfer').tap()
    await expect(other.getByTestId('active-player')).toHaveAttribute('data-phase', 'land')
    await expect(a.getByText('Your seat was moved to another device.')).toBeVisible()
    await expect(a.getByTestId('play-solo')).toBeVisible()
    expect(await a.evaluate(() => localStorage.getItem('king-oil:seat'))).toBeNull()
    await expect(other.getByTestId('cash')).toHaveText('$80,000')
    await other.reload()
    await expect(other.getByTestId('cash')).toHaveText('$80,000')
    expect(errors).toEqual([])
  } finally {
    host.disconnect()
    await Promise.all([a, b, other].map((p) => p.close()))
    await stop()
  }
})

test('two TVs, four touch controllers, spectator reconnect and synchronized animation audio', async ({
  browser,
}, info) => {
  test.setTimeout(360000)
  const stop = await start(info.outputPath('display.sqlite'))
  const tv = await browser.newPage({ viewport: { width: 1360, height: 850 } })
  const view = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const players = await Promise.all(['red', 'blue', 'yellow', 'white'].map(() => browser.newPage(pocket)))
  const errors: string[] = []
  const all = [tv, view, ...players]
  for (const p of all) {
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(45000)
  }
  try {
    await tv.addInitScript(() => {
      const original = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof original>) {
        if (this.buffer?.duration && this.buffer.duration > 10)
          document.body.dataset.effects = String(1 + Number(document.body.dataset.effects ?? 0))
        return original.apply(this, args)
      }
    })
    await tv.goto(origin)
    await tv.getByRole('button', { name: 'Host game' }).click()
    const room = (await tv.getByTestId('room-code').innerText()).trim()
    await tv.getByTestId('share-tv').click()
    const code = await tv.getByTestId('watch-code').innerText()
    expect(code).toHaveLength(8)
    await capture(tv, 'share-tv')
    await view.goto(origin + '/#/watch')
    await view.getByLabel('TV code').fill(code)
    await view.getByTestId('open-watch').click()
    await expect(view.getByTestId('watching')).toBeVisible({ timeout: 45000 })
    await expect(tv.getByTestId('viewer-count')).toHaveText('1')
    await expect(view.getByTestId('share-tv')).toHaveCount(0)
    const invite = view.getByTestId('watch-join')
    const qr = invite.getByAltText('Scan to join')
    await expect(qr).toBeInViewport({ ratio: 1 })
    await expect(invite.getByTestId('room-code')).toHaveText(room)
    const image = PNG.sync.read(Buffer.from((await qr.getAttribute('src'))!.split(',')[1], 'base64'))
    const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height)
    expect(decoded).toBeTruthy()
    const link = new URL(decoded!.data)
    expect(link.hash).toBe('#/join/' + room)
    expect(link.search).toBe('')
    await capture(view, 'watch-join')
    await view.getByRole('button', { name: 'Enlarge join QR code' }).click()
    await expect(view.getByRole('dialog', { name: 'Join the game' })).toBeVisible()
    await capture(view, 'watch-join-large')
    const colours = ['red', 'blue', 'yellow', 'white']
    for (const [i, p] of players.entries()) {
      await p.goto(origin + link.pathname + link.hash)
      await expect(p.getByLabel('Room code')).toHaveValue(room)
      await p.getByLabel('Player name').fill(['Clara', 'Wyatt', 'Rowan', 'Reese'][i])
      await p.getByLabel(colours[i], { exact: true }).tap()
      await p.getByRole('button', { name: 'Join room' }).tap()
      await p.getByTestId('ready').tap()
    }
    await expect(invite).toHaveCount(0)
    await expect(view.getByText('Table full')).toBeVisible()
    await expect(view.locator('.roster>div')).toHaveCount(4)
    await expect(view.getByRole('button', { name: 'Start game' })).toHaveCount(0)
    await view.reload()
    await expect(view.getByTestId('watching')).toBeVisible({ timeout: 45000 })
    expect(await view.evaluate(() => localStorage.getItem('king-oil:seat'))).toBeNull()
    const lobbyCues = Number(await tv.locator('body').getAttribute('data-effects'))
    await players[0].getByTestId('start').tap()
    await expect(view.getByTestId('tv-turn')).toBeVisible({ timeout: 40000 })
    await expect
      .poll(() => tv.locator('body').getAttribute('data-effects').then(Number))
      .toBeGreaterThan(lobbyCues)
    const actor = await Promise.race(
      players.map(async (p) => {
        await p.getByTestId('continue').waitFor()
        return p
      }),
    )
    await actor.getByTestId('continue').tap()
    await actor.locator('[data-testid^=plot-]').first().tap()
    await expect(view.getByText('Choosing a first property.')).toBeVisible()
    await expect(view.getByTestId('inspect')).toContainText('Plot', { timeout: 30000 })
    await expect(view.getByRole('button', { name: 'Pause' })).toHaveCount(0)
    await expect(view.getByRole('button', { name: 'Stop watching' })).toBeVisible()
    await expect(invite).toHaveCount(0)
    await capture(view, 'watch-live')
    await tv.getByRole('button', { name: 'Mute', exact: true }).click()
    const muted = await tv.locator('body').getAttribute('data-effects')
    await actor.getByTestId('buy').tap()
    await expect(view.getByText(/bought plot/).first()).toBeVisible({ timeout: 30000 })
    expect(await tv.locator('body').getAttribute('data-effects')).toBe(muted)
    await expect(view.getByTestId('continue')).toHaveCount(0)
    await expect(actor.getByTestId('continue')).toBeEnabled()
    expect(errors).toEqual([])
  } finally {
    await Promise.all(all.map((p) => p.close()))
    await stop()
  }
})
