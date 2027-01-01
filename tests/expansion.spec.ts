import { once } from 'node:events'
import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { createGameServer } from '../apps/server/src/server'
import { presetConfig } from '../packages/config/src/index'

async function localGame() {
  const server = createGameServer(':memory:')
  server.http.listen(0, '127.0.0.1')
  await once(server.http, 'listening')
  const address = server.http.address()
  if (!address || typeof address === 'string') throw Error('Missing test port')
  return { url: 'http://127.0.0.1:' + address.port, close: () => server.close() }
}

async function capture(p: Page, name: string) {
  if (!process.env.CAPTURE_DIR) return
  mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', timeout: 45000 })
}

const mobile = { width: 390, height: 844 }
const desktop = { width: 1240, height: 820 }
const fold = (p: Page, name: string) => p.locator('.opt-fold > summary').filter({ hasText: name }).click()

test('mobile setup, local presets and a twelve-seat solo game across both layouts', async ({ browser }) => {
  const game = await localGame()
  const p = await browser.newPage({
    viewport: mobile,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const id = (name: string) => p.getByTestId(name)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  try {
    await p.goto(game.url + '/#/solo')
    await id('game-options').tap()
    const dialog = p.getByRole('dialog', { name: 'Game options' })
    await expect(id('table-summary')).toContainText('32 cards · 7 land (21.875%)')
    await expect(id('max-players').locator('option')).toHaveCount(3)
    await id('game-preset').selectOption('tycoon')
    await expect(id('max-players')).toHaveValue('12')
    await capture(p, 'tycoon-phone')
    await fold(p, 'Board')
    await p.getByLabel('Board size').selectOption('manual')
    await expect(p.getByLabel('Properties', { exact: true })).toHaveValue('12')
    await p.getByLabel('Properties', { exact: true }).fill('7')
    await expect(id('apply-options')).toBeDisabled()
    await p.getByLabel('Board size').selectOption('auto')
    await fold(p, 'Economy')
    await p.getByLabel('Cash supply').selectOption('custom')
    await expect(id('apply-options')).toBeEnabled()
    await p.getByLabel('Cash supply').selectOption('classic')
    await expect(dialog.locator('.opt-body > .opt-fold > summary')).toHaveText([
      /^General/,
      /^Board/,
      /^Economy/,
      /^Cards/,
      /^Gameplay/,
      /^Experimental modules/,
      /^Player assistance/,
      /^Testing & saved presets/,
    ])
    await fold(p, 'Experimental modules')
    const modules = dialog.locator('.opt-fold').filter({ hasText: 'Experimental modules' })
    await expect(modules.getByRole('heading', { level: 3 })).toHaveText([
      'Teams & planning',
      'Trading & infrastructure',
      'Market & surveys',
      'Wildcat events',
    ])
    await expect(modules.getByRole('heading', { level: 4 })).toHaveText([
      'All companies',
      'One region',
      'Individual company',
    ])
    await expect(modules.locator('.opt-event .opt-check')).toHaveText([
      'Oil boom',
      'Oil market crash',
      'Drilling moratorium',
      'Regional oil shortage',
      'Equipment failure',
      'Geological discovery',
      'Government drilling grant',
      'Improved drilling technology',
      'Pipeline inspection',
      'Tax rebate',
    ])
    await modules.locator('summary').evaluate((node) => node.scrollIntoView({ block: 'start' }))
    await capture(p, 'experimental-controls')
    await modules
      .getByText('Wildcat events', { exact: true })
      .evaluate((node) => node.scrollIntoView({ block: 'start' }))
    await capture(p, 'event-settings')
    await expect(p.getByLabel('Expansion cards')).toBeChecked()
    await expect(p.getByLabel('Oil boom', { exact: true })).toBeChecked()
    await p.getByLabel('Dynamic market events').uncheck()
    await expect(p.getByLabel('Oil boom')).toBeDisabled()
    await p.getByLabel('Dynamic market events').check()
    await p.getByLabel('Oil boom', { exact: true }).check()
    await expect(id('table-summary')).toContainText('Oil boom × 1')
    await p.getByLabel('Dynamic market events').uncheck()
    await expect(id('table-summary')).not.toContainText('Oil boom')
    await p.getByLabel('Expansion cards').uncheck()
    await fold(p, 'Gameplay')
    await expect(p.getByLabel('Computer offers')).not.toBeChecked()
    await p.getByLabel('Computer offers').check()
    await expect(id('table-summary')).toContainText('Computer offers · 45s')
    const seconds = p.getByLabel('Seconds to negotiate')
    await seconds.fill('10')
    await expect(id('apply-options')).toBeDisabled()
    await seconds.fill('75')
    await p.getByLabel('Limit per player').selectOption('2')
    await expect(id('table-summary')).toContainText('75s to negotiate · At most once every 2 rounds')
    await seconds.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await capture(p, 'offer-options')
    await p.getByLabel('Victory').selectOption('rounds')
    await p.getByLabel('Rounds', { exact: true }).fill('1')
    await fold(p, 'Player assistance')
    await p.getByLabel('Assistance level').selectOption('experienced')
    await fold(p, 'Testing & saved presets')
    await p.getByLabel('Preset name').fill('Family night')
    await dialog.getByRole('button', { name: 'Save preset' }).click()
    const download = p.waitForEvent('download')
    await dialog.getByRole('button', { name: 'Export JSON' }).click()
    const file = await (await download).path()
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({
      config: { maxPlayers: 12, target: 1, computerOffers: true, offerSeconds: 75, offerInterval: 2 },
    })
    await id('game-preset').selectOption('classic')
    await dialog.getByRole('button', { name: 'Family night', exact: true }).click()
    await expect(id('game-preset')).toHaveValue('tycoon')
    await id('apply-options').tap()
    await id('bot-count-11').tap()
    await id('solo-personality-11').selectOption('strategic')
    await id('solo-speed').selectOption('fast')
    await id('game-options').tap()
    await expect(id('table-summary')).toContainText('12 players · 54 properties · 507 sites')
    await expect(id('table-summary')).toContainText('96 cards · 21 land')
    await id('table-summary').scrollIntoViewIfNeeded()
    await capture(p, 'twelve-seat-summary')
    await id('apply-options').tap()
    await id('start-solo').tap()
    await id('solo-pause').tap()
    await expect(id('solo-pause')).toHaveAccessibleName('Resume play')
    await expect(p.locator('.wheel-key > span')).toHaveCount(12)
    await capture(p, 'twelve-seat-wheel')
    await id('solo-pause').tap()
    await expect(id('solo-pause')).toHaveAccessibleName('Pause game')
    if (await id('continue').isVisible()) await id('continue').tap()
    else await id('skip-bots').tap()
    const plot = p.locator('[data-testid^="plot-"]').first()
    await expect(plot).toBeVisible({ timeout: 40000 })
    await expect(p.getByLabel('Zoom to property').locator('option')).toHaveCount(55)
    await expect(p.getByLabel('Filter by ownership').locator('option')).toHaveCount(16)
    await expect(p.locator('.toast')).toHaveCount(0)
    await capture(p, 'twelve-seat-land-phone')
    await plot.tap()
    await expect(id('buy')).toBeEnabled()
    await p.setViewportSize(desktop)
    await expect(p.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await expect(id('buy')).toBeEnabled({ timeout: 45000 })
    await expect(p.locator('.desk.split')).toBeVisible()
    await capture(p, 'twelve-seat-land-desktop')
    const pending = await p.locator('.ph-selection b').first().innerText()
    await p.getByLabel('Find a property').click()
    await p.locator('.plot-float .recent-open').click()
    const recent = p.getByRole('dialog', { name: 'Recent moves' })
    await expect(recent).toBeVisible()
    await capture(p, 'recent-desktop')
    await recent.getByLabel('Close recent moves').click()
    await p.locator('.plot-float .overview-open').click()
    const overview = p.getByRole('dialog', { name: 'Field overview' })
    await overview.getByRole('button', { name: 'My land' }).click()
    await expect(overview).toContainText('You don’t own any land yet.')
    await overview.getByRole('button', { name: 'All', exact: true }).click()
    await overview.getByRole('combobox', { name: 'Inspect plot' }).selectOption('54')
    await capture(p, 'overview-desktop')
    await overview.getByRole('button', { name: 'View plot 54' }).click()
    await expect(p.getByLabel('Find a property')).toContainText('#54')
    await expect(p.locator('.ph-selection b').first()).toHaveText(pending, { useInnerText: true })
    await capture(p, 'overview-3d')
    await expect(id('buy')).toBeEnabled()
    await p.setViewportSize(mobile)
    await expect(id('buy')).toBeEnabled()
    await id('buy').tap()
    await id('continue').tap()
    // Bots can act on both sides of the only human's regular turn.
    for (const next of ['draw', 'report-lobby']) {
      await expect(id(next).or(id('skip-bots'))).toBeVisible()
      if (await id('skip-bots').isVisible()) await id('skip-bots').tap()
      await expect(id(next)).toBeVisible({ timeout: 45000 })
      if (next === 'draw') {
        await id('turn-history').tap()
        await expect(id('history-map')).toBeVisible()
        await id('history-map').tap()
        await expect(p.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
        await expect(id('activity-log')).toContainText('outlined in gold')
        await p.waitForTimeout(1200)
        await capture(p, 'twelve-seat-map')
        await id('close-history').tap()
        await expect(id('draw')).toBeEnabled()
        await id('draw').tap()
        await id('continue').tap()
        await expect(id('declare-1').or(id('end'))).toBeVisible()
        if (await id('declare-1').isVisible()) {
          await id('declare-1').tap()
          await p.locator('[data-testid^="site-"]').first().tap()
          await id('drill').tap()
          await id('continue').tap()
        }
        await id('end').tap()
      }
    }
    await expect(p.locator('.report-kicker')).toHaveText('Round limit reached · 12 turns')
    await expect(p.locator('.score-grid article')).toHaveCount(12)
    await capture(p, 'twelve-seat-results')
    const previous = p.url()
    await id('rematch').tap()
    await expect(p.locator('.wheel-key > span')).toHaveCount(12)
    expect(p.url()).not.toBe(previous)
    await expect(id('report-lobby')).toHaveCount(0)
    expect(errors).toEqual([])
  } finally {
    await p.close()
    await game.close()
  }
})

test('host imports rules and two controllers revalidate private plans before a survey', async ({
  browser,
}) => {
  const game = await localGame()
  const host = await browser.newPage({ viewport: desktop, reducedMotion: 'reduce' })
  const phone = { viewport: mobile, isMobile: true, hasTouch: true, reducedMotion: 'reduce' as const }
  const a = await browser.newPage(phone)
  const b = await browser.newPage(phone)
  const errors: string[] = []
  for (const p of [host, a, b]) p.on('pageerror', (e) => errors.push(e.message))
  try {
    // Exercise the 2D fallback on an older desktop while both controllers are connected.
    await host.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(target, canvas, args) {
          return args[0] === 'webgl2' ? null : Reflect.apply(target, canvas, args)
        },
      })
    })
    await host.goto(game.url)
    await host.getByTestId('game-options').click()
    await fold(host, 'Testing & saved presets')
    const setup = {
      config: {
        ...presetConfig('sandbox'),
        maxPlayers: 2,
        properties: 18,
        turnSeconds: 90,
        planning: true,
        surveys: true,
        assistance: 'experienced',
      },
    }
    const apply = host.getByTestId('apply-options')
    await host.getByLabel('Or paste JSON').fill('{"config":{"version":2}}')
    await host.getByRole('button', { name: 'Import JSON' }).click()
    await expect(host.locator('.opt-dialog [role=status]')).toContainText('Cannot import')
    await expect(host.getByTestId('game-preset')).toHaveValue('classic')
    await host.getByLabel('Import a configuration file').setInputFiles({
      name: 'my-table.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(setup)),
    })
    await expect(host.getByTestId('game-preset')).toHaveValue('sandbox')
    await apply.click()
    await host.getByRole('button', { name: 'Host game' }).click()
    await expect(host.getByLabel('Top-down board, WebGL unavailable')).toBeVisible()
    const code = (await host.getByTestId('room-code').innerText()).trim()
    for (const [p, name, colour] of [
      [a, 'Adele', 'sky'],
      [b, 'Max', 'green'],
    ] as const) {
      await p.goto(game.url + '/#/join/' + code)
      await p.getByLabel('Player name').fill(name)
      await p.getByRole('button', { name: colour, exact: true }).tap()
      await p.getByRole('button', { name: 'Join room' }).tap()
      await p.getByTestId('ready').tap()
    }
    await expect(host.getByTestId('idle-option')).toHaveCount(0)
    await expect(a.getByTestId('start')).toBeEnabled()
    await expect(a.getByTestId('game-options')).toHaveCount(0)
    await host.getByRole('button', { name: /Edit game settings/ }).click()
    await expect(host.getByTestId('game-preset')).toHaveValue('sandbox')
    await expect(host.getByTestId('max-players')).toHaveValue('2')
    await expect(apply).toBeDisabled()
    await host.getByTestId('game-preset').selectOption('classic')
    await host.getByLabel('Cancel changes').click()
    await expect(a.getByTestId('start')).toBeEnabled()
    await host.getByTestId('game-options').click()
    await expect(host.getByTestId('game-preset')).toHaveValue('sandbox')
    await host.getByTestId('max-players').selectOption('6')
    await capture(host, 'edit-lobby')
    await apply.click()
    await expect(host.getByTestId('room-code')).toHaveText(code)
    await capture(host, 'updated-lobby')
    for (const phone of [a, b]) {
      await expect(phone.getByText(/host updated the game settings/)).toBeVisible()
      await expect(phone.getByText('2–6 players · 2 joined')).toBeVisible()
      await expect(phone.getByTestId('ready')).toHaveText(/I’m ready/)
    }
    await a.getByTestId('ready').tap()
    await b.getByTestId('ready').tap()
    await a.getByTestId('start').tap()
    await expect(host.getByTestId('game-options')).toHaveCount(0)
    await expect(a.getByTestId('first-buyer')).toHaveText(/buys first/)
    const first = (await a.getByTestId('first-buyer').textContent())?.includes('Adele') ? a : b
    const other = first === a ? b : a
    const tap = (p: Page, id: string) => p.getByTestId(id).tap()
    await tap(first, 'continue')
    await expect(first.getByTestId('idle-timer')).toContainText('Turn limit')
    // Move only the displays into the final seconds, never the server clock.
    for (const phone of [first, other]) await phone.clock.setFixedTime(new Date(Date.now() + 84000))
    await expect(first.getByTestId('turn-warning')).toContainText('Final 10 seconds')
    await expect(other.getByTestId('turn-warning')).toHaveCount(0)
    for (const phone of [first, other]) await phone.clock.setFixedTime(new Date())
    await expect(first.getByTestId('turn-warning')).toHaveCount(0)
    await tap(other, 'phone-company')
    await tap(other, 'add-plan')
    await tap(other, 'add-plan')
    await expect(other.getByTestId('plan')).toContainText('Buy plot 1')
    await expect(other.getByTestId('confirm-plan')).toHaveCount(0)
    await tap(first, 'plot-1')
    await tap(first, 'buy')
    await expect(other.getByTestId('plan')).toContainText('No longer available')
    await tap(first, 'continue')
    await expect(other.locator('.ph-queued')).toContainText('Buy plot 2')
    await expect(other.getByTestId('cash')).toHaveText('$80,000')
    await capture(other, 'private-plan')
    await tap(other, 'confirm-plan')
    await expect(other.getByTestId('cash')).toHaveText('$72,000')
    await tap(other, 'continue')
    await expect(first.getByTestId('draw')).toBeEnabled()
    await tap(first, 'phone-properties')
    await tap(first, 'survey')
    await expect(first.getByTestId('cash')).toHaveText('$65,500')
    await expect(first.getByTestId('surveys')).toContainText('signal across the property')
    await first.getByTestId('surveys').scrollIntoViewIfNeeded()
    await capture(first, 'private-survey')
    await tap(other, 'phone-properties')
    await expect(other.getByTestId('surveys')).not.toContainText('signal across the property')
    expect(errors).toEqual([])
  } finally {
    await Promise.all([host.close(), a.close(), b.close()])
    await game.close()
  }
})

test('the Moderate preset lets twelve companies take private opening turns on a shared phone', async ({
  browser,
}) => {
  const game = process.env.TEST_OFFLINE_KIT
    ? { url: 'http://127.0.0.1:3074', close: async () => {} }
    : await localGame()
  const p = await browser.newPage({
    viewport: mobile,
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  const id = (name: string) => p.getByTestId(name)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  try {
    await p.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(game.url + '/')
        ? r.continue()
        : r.abort(),
    )
    await p.goto(game.url)
    await id('play-shared').tap()
    await id('game-options').tap()
    await fold(p, 'Testing & saved presets')
    await p.getByLabel('Import a configuration file').setInputFiles('docs/balance/presets/B-classic-30.json')
    await expect(id('game-preset')).toHaveValue('expanded')
    await id('apply-options').tap()
    await p.getByRole('button', { name: '12', exact: true }).tap()
    await expect(p.getByLabel('Player 12 name')).toBeVisible()
    await id('game-options').tap()
    await expect(id('table-summary')).toContainText('96 cards · 29 land')
    await expect(id('table-summary')).toContainText('54 properties · 507 sites')
    await id('table-summary').scrollIntoViewIfNeeded()
    await capture(p, 'moderate-summary')
    await id('apply-options').tap()
    await id('start-shared').tap()
    const buyers = new Set<string>()
    for (let plot = 1; plot <= 12; plot++) {
      await expect(id('take-seat')).toBeEnabled()
      await expect(id('cash')).toHaveCount(0)
      const name = await id('handoff').locator('h2').innerText()
      expect(buyers.has(name)).toBe(false)
      buyers.add(name)
      if (plot === 7) {
        await p.reload()
        await expect(id('handoff').locator('h2')).toHaveText(name)
        await expect(id('cash')).toHaveCount(0)
      }
      await id('take-seat').tap()
      if (plot === 1) await id('continue').tap()
      await expect(id('cash')).toHaveText('$80,000')
      await id('plot-' + plot).tap()
      await id('buy').tap()
      await expect(id('cash')).not.toHaveText('$80,000')
      await id('continue').tap()
    }
    expect(buyers.size).toBe(12)
    await expect(id('take-seat').or(id('draw'))).toBeVisible()
    if (await id('take-seat').isVisible()) await id('take-seat').tap()
    await expect(id('draw')).toBeEnabled()
    expect(errors).toEqual([])
  } finally {
    await p.close()
    await game.close()
  }
})
