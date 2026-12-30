import { DatabaseSync } from 'node:sqlite'
import { playthrough } from './playthrough'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { test, expect, type Page } from '@playwright/test'
import { presetConfig } from '../packages/config/src/index'
import { createGameServer } from '../apps/server/src/server'
import { Store } from '../apps/server/src/store'

async function serve(path: string) {
  const game = createGameServer(path)
  game.http.listen(0, '127.0.0.1')
  await once(game.http, 'listening')
  const address = game.http.address()
  if (!address || typeof address === 'string') throw Error('Missing port')
  return { url: 'http://127.0.0.1:' + address.port, close: () => game.close() }
}
const mobile = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce' as const,
}
async function capture(page: Page, name: string) {
  if (!process.env.CAPTURE_DIR) return
  mkdirSync(process.env.CAPTURE_DIR, { recursive: true })
  await page.screenshot({ path: process.env.CAPTURE_DIR + '/' + name + '.png', timeout: 45000 })
}

test('the host sends a restricted invitation and the recipient joins from Friends', async ({
  browser,
}, info) => {
  const game = await serve(info.outputPath('private.sqlite'))
  const host = await browser.newPage(mobile)
  const guest = await browser.newPage(mobile)
  try {
    for (const [i, page] of [host, guest].entries()) {
      await page.goto(game.url)
      await page.getByTestId('account-open').click()
      await page.getByTestId('account-register').click()
      await page.getByTestId('account-email').fill('invite' + i + '@example.org')
      await page.getByTestId('account-password').fill('local game fixture ' + i)
      await page.getByTestId('account-submit').click()
      await page.getByTestId('tab-Friends').click()
      await expect(page.getByTestId('friend-code')).toBeVisible()
    }
    await guest.getByTestId('friend-input').fill(await host.getByTestId('friend-code').innerText())
    await guest.getByTestId('friend-request').click()
    await expect(guest.getByText('Friend request sent.')).toBeVisible()
    await host.getByTestId('friends-refresh').click()
    await host.getByTestId('friend-accept').click()
    await expect(host.getByText('Friend added.')).toBeVisible()
    await host.getByRole('button', { name: 'Done', exact: true }).click()
    await host.getByLabel('Host by invitation only').check()
    await host.getByRole('button', { name: 'Host game' }).click()
    const code = await host.getByTestId('room-code').innerText()
    await expect(host.getByAltText('Scan to join')).toHaveCount(0)
    await expect(host.locator('.viewport canvas')).toBeVisible({ timeout: 45000 })
    await capture(host, 'private-host')
    await host.getByTestId('lobby-friends').click()
    await host.getByTestId('friend-invite').click()
    await expect(host.getByText('Cancel invite')).toBeVisible()
    await guest.getByTestId('friends-refresh').click()
    await expect(guest.getByText(/Invite-only table/)).toBeVisible()
    await capture(guest, 'private-invitation')
    await guest.getByTestId('friend-join').click()
    await expect(guest.getByLabel('Room code')).toHaveValue(code)
    await guest.getByLabel('Player name').fill('Sam')
    await guest.getByRole('button', { name: 'Join room' }).click()
    await expect(guest.getByTestId('ready')).toBeVisible()
  } finally {
    await Promise.all([host.close(), guest.close()])
    await game.close()
  }
})

test('teammates exchange and clear a private signal from Company', async ({ browser }, info) => {
  const path = info.outputPath('team.sqlite')
  const store = new Store(path)
  const host = store.access({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('tycoon'), teamSize: 2, assistance: 'experienced' } },
  })
  const code = host.game.code
  const seats = (['red', 'blue', 'yellow', 'white'] as const).map((colour, i) =>
    store.access({ type: 'join', code, colour, name: ['Cara', 'Hugo', 'Mia', 'Alex'][i] }),
  )
  const present = new Set(seats.map((s) => s.actor))
  for (const { actor } of seats)
    store.command(
      { actor, code },
      { id: randomUUID(), revision: store.read(code).revision, action: { type: 'ready', ready: true } },
      present,
    )
  const started = store.command(
    { code, actor: host.actor },
    { id: randomUUID(), revision: store.read(code).revision, action: { type: 'start' } },
    present,
  )
  store.command(
    { code, actor: started.game.active! },
    { id: randomUUID(), revision: started.game.revision, action: { type: 'continue' } },
    present,
  )
  store.close()
  const game = await serve(path)
  const a = await browser.newPage(mobile)
  const b = await browser.newPage(mobile)
  try {
    for (const [page, seat] of [
      [a, seats[0]],
      [b, seats[2]],
    ] as const) {
      await page.addInitScript((data) => localStorage.setItem('king-oil:seat', JSON.stringify(data)), {
        seatId: seat.actor,
        token: seat.token,
        code,
      })
      await page.goto(game.url + '/#/room/' + code)
      await page.getByTestId('phone-company').click()
    }
    await a.getByLabel('Signal plot').selectOption('7')
    await a.getByTestId('send-signal').click()
    const notice = b.getByText(/Review this plot · Plot 7/)
    await expect(notice).toBeVisible()
    await notice.scrollIntoViewIfNeeded()
    await capture(b, 'private-team')
    await a.getByText('Clear signal').click()
    await expect(notice).toHaveCount(0)
  } finally {
    await Promise.all([a.close(), b.close()])
    await game.close()
  }
})

async function finishedTable(path: string) {
  const store = new Store(path)
  const {
    game: { code },
  } = store.access({ type: 'create', publicCash: false })
  // Use a completed two-player fixture with its stable actor IDs, keeping the
  // real session secrets issued by the disposable server.
  const completed = playthrough(2, false, 1)
  const seats = completed.seats.map(({ name, colour, id }) => {
    const { actor, token } = store.access({ type: 'join', code, name, colour })
    if (!token) throw Error('Missing controller credential.')
    return { actor, seatId: id, token }
  })
  store.close()
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify({ ...completed, code }), code)
  for (const { actor, seatId } of seats)
    db.prepare('UPDATE credentials SET actor=? WHERE room=? AND actor=?').run(seatId, code, actor)
  db.close()
  return { game: await serve(path), seats, code }
}

test('a second player sees the rematch invitation and returns to the same lobby', async ({
  browser,
}, info) => {
  const { game, seats, code } = await finishedTable(info.outputPath('rematch.sqlite'))
  const first = await browser.newPage(mobile)
  const other = await browser.newPage(mobile)
  try {
    for (const [page, { seatId, token }] of [
      [first, seats[0]],
      [other, seats[1]],
    ] as const) {
      await page.addInitScript((data) => localStorage.setItem('king-oil:seat', JSON.stringify(data)), {
        code,
        seatId,
        token,
      })
      await page.goto(game.url + '/#/room/' + code)
      await expect(page.getByTestId('rematch')).toHaveText('Play again')
    }
    await first.getByTestId('rematch').click()
    await expect(first.getByTestId('ready')).toBeVisible()
    await expect(other.getByTestId('rematch')).toHaveText('Join rematch')
    await capture(other, 'rematch-waiting')
    await other.getByTestId('rematch').click()
    await expect(other.getByTestId('ready')).toBeVisible()
    expect(other.url()).toBe(first.url())
    expect(first.url()).not.toContain(code)
    await first.getByTestId('ready').click()
    await other.getByTestId('ready').click()
    await expect(first.getByTestId('start')).toBeEnabled()
    await capture(first, 'rematch-ready')
  } finally {
    await Promise.all([first.close(), other.close()])
    await game.close()
  }
})

test('home offers a private rematch after leaving results, including after refresh', async ({
  browser,
}, info) => {
  const { game, seats, code } = await finishedTable(info.outputPath('home.sqlite'))
  const first = await browser.newPage({ viewport: { width: 1280, height: 840 }, reducedMotion: 'reduce' })
  const other = await browser.newPage(mobile)
  const dismiss = await browser.newPage(mobile)
  try {
    for (const [page, { seatId, token }] of [
      [first, seats[0]],
      [other, seats[1]],
      [dismiss, seats[0]],
    ] as const) {
      await page.goto(game.url + '/version')
      await page.evaluate((data) => localStorage.setItem('king-oil:seat', JSON.stringify(data)), {
        code,
        seatId,
        token,
      })
      await page.goto(game.url + '/#/room/' + code)
      await page.getByTestId('report-lobby').click()
      await expect(page.getByTestId('home-rematch')).toHaveText('Play again')
      expect(await page.evaluate(() => localStorage.getItem('king-oil:seat'))).toBeNull()
      await expect(page.getByText('Resume ' + code)).toHaveCount(0)
      expect(await page.evaluate((secret) => JSON.stringify(sessionStorage).includes(secret), token)).toBe(
        false,
      )
    }
    await dismiss.getByRole('button', { name: 'Dismiss rematch' }).click()
    await dismiss.reload()
    await expect(dismiss.getByTestId('play-solo')).toBeVisible()
    expect(await dismiss.evaluate(() => sessionStorage.getItem('king-oil:rematch'))).toBeNull()
    await expect(dismiss.getByTestId('home-rematch')).toHaveCount(0)
    await capture(first, 'return-desktop')
    await first.getByTestId('home-rematch').click()
    await expect(first.getByTestId('ready')).toBeVisible()
    await other.reload()
    await expect(other.getByTestId('home-rematch')).toHaveText('Join rematch')
    await capture(other, 'return-phone')
    await other.getByTestId('home-rematch').click()
    await expect(other.getByTestId('ready')).toBeVisible()
    expect(first.url()).toBe(other.url())
    expect(await other.evaluate(() => sessionStorage.getItem('king-oil:rematch'))).toBeNull()
    await first.getByTestId('ready').click()
    await other.getByTestId('ready').click()
    await expect(first.getByTestId('start')).toBeEnabled()
  } finally {
    await Promise.all([first.close(), other.close(), dismiss.close()])
    await game.close()
  }
})

test('a solo player saves from Settings, resumes on another device and closes a save', async ({
  browser,
}, info) => {
  const game = await serve(info.outputPath('saves.sqlite'))
  const phone = await browser.newPage(mobile)
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 840 }, reducedMotion: 'reduce' })
  async function login(page: Page, create = false) {
    await page.goto(game.url)
    await page.getByTestId('account-open').click()
    if (create) await page.getByTestId('account-register').click()
    await page.getByTestId('account-email').fill('solo-saves@example.org')
    await page.getByTestId('account-password').fill('local save fixture only')
    await page.getByTestId('account-submit').click()
    await expect(page.getByTestId('account-history')).toBeVisible()
  }
  try {
    await login(phone, true)
    await expect(phone.getByTestId('save-count')).toHaveText('0 / 3')
    await phone.getByRole('button', { name: 'Done', exact: true }).click()
    await phone.getByTestId('play-solo').tap()
    await phone.getByTestId('start-solo').tap()
    await phone.getByLabel('Settings', { exact: true }).first().tap()
    await expect(phone.getByTestId('save-exit')).toBeVisible()
    await capture(phone, 'save-exit')
    await phone.getByTestId('save-exit').tap()
    await expect(phone.getByTestId('play-solo')).toBeVisible()
    await login(desktop)
    await expect(desktop.getByTestId('save-count')).toHaveText('1 / 3')
    await expect(desktop.getByTestId('solo-save')).toContainText('Paused')
    await capture(desktop, 'solo-saves')
    await desktop.getByTestId('move-seat').click()
    await desktop.getByTestId('confirm-transfer').click()
    await expect(desktop.getByTestId('solo-pause')).toHaveAccessibleName('Resume play')
    await phone.getByTestId('account-open').tap()
    await phone.getByRole('button', { name: 'Close game', exact: true }).tap()
    await phone.getByRole('button', { name: 'Cancel', exact: true }).tap()
    await expect(phone.getByTestId('save-count')).toHaveText('1 / 3')
    await phone.getByRole('button', { name: 'Close game', exact: true }).tap()
    await phone.getByTestId('confirm-close-save').tap()
    await expect(phone.getByTestId('save-count')).toHaveText('0 / 3')
    await expect(desktop.getByTestId('play-solo')).toBeVisible()
    await phone.getByRole('button', { name: 'Done', exact: true }).tap()
    await expect(phone.getByText(/^Resume /)).toHaveCount(0)
  } finally {
    await Promise.all([phone.close(), desktop.close()])
    await game.close()
  }
})

test('the player admin can confirm or cancel skipping a disconnected player', async ({ browser }, info) => {
  const path = info.outputPath('admin.sqlite')
  const store = new Store(path)
  const host = store.access({
    type: 'create',
    publicCash: false,
    setup: { config: { ...presetConfig('expanded'), assistance: 'experienced' } },
  })
  const code = host.game.code
  const admin = store.access({ type: 'join', name: 'Clara', colour: 'red', code })
  const away = store.access({ type: 'join', name: 'Erin', colour: 'blue', code })
  const present = new Set([admin.actor, away.actor])
  for (const { actor } of [admin, away])
    store.command(
      { actor, code },
      { id: randomUUID(), revision: store.read(code).revision, action: { type: 'ready', ready: true } },
      present,
    )
  const started = store.command(
    { actor: admin.actor, code },
    { id: randomUUID(), revision: store.read(code).revision, action: { type: 'start' } },
    present,
  )
  store.command(
    { code, actor: started.game.active! },
    { id: randomUUID(), revision: started.game.revision, action: { type: 'continue' } },
    present,
  )
  store.close()
  const db = new DatabaseSync(path)
  db.prepare("UPDATE rooms SET snapshot=json_set(snapshot,'$.active',?) WHERE code=?").run(away.actor, code)
  db.close()
  const game = await serve(path)
  const phone = await browser.newPage(mobile)
  try {
    await phone.addInitScript((data) => localStorage.setItem('king-oil:seat', JSON.stringify(data)), {
      seatId: admin.actor,
      code,
      token: admin.token,
    })
    await phone.goto(game.url + '/#/room/' + code)
    await phone.getByTestId('admin-options').tap()
    await expect(phone.getByTestId('skip-turn')).toHaveText('Skip Erin’s turn')
    await capture(phone, 'admin-skip')
    phone.once('dialog', (dialog) => dialog.dismiss())
    await phone.getByTestId('skip-turn').tap()
    await expect(phone.getByTestId('active-player')).toHaveAttribute('data-seat', away.actor)
    phone.once('dialog', (dialog) => dialog.accept())
    await phone.getByTestId('skip-turn').tap()
    await expect(phone.getByTestId('active-player')).toHaveAttribute('data-seat', admin.actor)
    await expect(phone.getByTestId('admin-options')).toHaveCount(0)
  } finally {
    await phone.close()
    await game.close()
  }
})

test('device volume persists from the lobby and controls the live soundtrack independently', async ({
  browser,
}, info) => {
  const game = await serve(info.outputPath('music.sqlite'))
  const phone = await browser.newPage(mobile)
  const settings = phone.getByLabel('Settings', { exact: true }).first()
  const effects = phone.getByRole('slider', { name: 'Sound effects' })
  const music = phone.getByRole('slider', { name: 'Background music' })
  const mute = phone.getByRole('switch', { name: 'Mute sound' })
  type Probe = Window & { radio?: HTMLMediaElement; gains: GainNode[] }
  try {
    await phone.addInitScript(() => {
      const probe = window as unknown as Probe
      probe.gains = []
      const gain = AudioContext.prototype.createGain
      AudioContext.prototype.createGain = function () {
        const node = gain.call(this)
        probe.gains.push(node)
        return node
      }
      const attach = AudioContext.prototype.createMediaElementSource
      AudioContext.prototype.createMediaElementSource = function (element) {
        probe.radio = element
        return attach.call(this, element)
      }
    })
    const playback = () =>
      phone.evaluate(() => {
        const { gains, radio } = window as unknown as Probe
        return {
          volumes: gains.slice(0, 2).map((node) => Math.round(node.gain.value * 100)),
          playing: !!radio?.loop && !radio.paused,
          seconds: radio?.currentTime,
        }
      })
    await phone.goto(game.url)
    await settings.tap()
    await expect(effects).toHaveValue('100')
    await expect(music).toHaveValue('20')
    const follow = phone.getByRole('switch', { name: 'Follow computer moves in 3D' })
    const gameplay = phone.locator('.settings-group > summary').filter({ hasText: 'Gameplay' })
    await gameplay.tap()
    await expect(follow).toBeChecked()
    await follow.tap()
    await effects.fill('35')
    await music.fill('0')
    await phone.reload()
    await phone.getByTestId('play-solo').tap()
    await phone.getByTestId('start-solo').tap()
    await settings.tap()
    if (!(await follow.isVisible())) await gameplay.tap()
    await expect(follow).not.toBeChecked()
    await expect(effects).toHaveValue('35')
    await expect(music).toHaveValue('0')
    expect((await playback()).seconds).toBeUndefined()
    await music.fill('25')
    await expect.poll(async () => (await playback()).seconds ?? 0).toBeGreaterThan(0.1)
    expect(await playback()).toMatchObject({ volumes: [35, 25], playing: true })
    await capture(phone, 'audio-settings')
    await effects.fill('0')
    await expect.poll(playback).toMatchObject({ volumes: [0, 25], playing: true })
    await mute.tap()
    await expect.poll(playback).toMatchObject({ volumes: [0, 0], playing: false })
    await mute.tap()
    await expect.poll(playback).toMatchObject({ volumes: [0, 25], playing: true })
    await music.fill('0')
    await expect.poll(playback).toMatchObject({ playing: false })
  } finally {
    await phone.close()
    await game.close()
  }
})

test('the Western playlist credits each artist, loops and carries from the main menu into play', async ({
  browser,
}, info) => {
  const game = await serve(info.outputPath('playlist.sqlite'))
  const phone = await browser.newPage(mobile)
  const settings = phone.getByLabel('Settings', { exact: true }).first()
  const list = phone.locator('.ko-playlist')
  const ids = [618214, 636460, 350098, 314736, 149423]
  const artists = ['The_Mountain', 'Monume', 'TuneTank', 'VinceMcGill', 'Roybushband']
  const starts = [0, 128.7, 256.4, 411.4, 524.7]
  const requests: string[] = []
  phone.on('request', (req) => {
    if (req.url().includes('pixabay.com')) requests.push(req.url())
  })
  try {
    await phone.addInitScript(() => {
      const attach = AudioContext.prototype.createMediaElementSource
      AudioContext.prototype.createMediaElementSource = function (el) {
        el.id = 'test-player'
        document.body.appendChild(el)
        return attach.call(this, el)
      }
    })
    await phone.goto(game.url)
    await settings.tap()
    await expect(phone.locator('.settings-group > summary')).toHaveText([
      'Audio',
      'Gameplay',
      'Display & accessibility',
      'About King Oil',
    ])
    await capture(phone, 'settings')
    await list.locator('summary').tap()
    await expect(list.locator('li a')).toHaveCount(5)

    await list.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await capture(phone, 'music')
    const player = phone.locator('#test-player')
    const current = list.locator('.ko-playing')
    await expect
      .poll(() =>
        player.evaluate(
          (e: HTMLMediaElement) =>
            e.loop && !e.paused && e.currentTime > 0 && Math.abs(e.duration - 644) < 0.1,
        ),
      )
      .toBe(true)
    for (const [i, id] of ids.entries()) {
      const row = list.locator('li').nth(i)
      await expect(row).toContainText(artists[i])
      await expect(row.locator('a')).toHaveAttribute(
        'href',
        new RegExp('^https://pixabay.com/music/.*-' + id + '/$'),
      )
      await expect(current).toContainText(artists[i])
      await player.evaluate(
        (e: HTMLMediaElement, boundary) => {
          e.currentTime = boundary - 0.3
        },
        starts[i + 1] ?? 644,
      )
    }
    await expect(current).toContainText(artists[0])
    await list.getByLabel('Next track').tap()
    await expect(current).toContainText(artists[1])
    await list.getByLabel('Previous track').tap()
    await expect(current).toContainText(artists[0])
    await list.getByLabel('Repeat current track').tap()
    await player.evaluate((e: HTMLMediaElement) => {
      e.currentTime = 128.45
    })
    await expect.poll(() => player.evaluate((e: HTMLMediaElement) => e.currentTime)).toBeLessThan(4)
    await expect(current).toContainText(artists[0])
    await list.getByLabel('Repeat current track').tap()
    await list.getByLabel('Shuffle').tap()
    await player.evaluate((e: HTMLMediaElement) => {
      e.currentTime = 128.45
    })
    await expect(current).not.toContainText(artists[0])
    const credit = await current.textContent()
    const shuffled = artists.findIndex((artist) => credit?.includes(artist))
    expect(shuffled).toBeGreaterThan(0)
    // Simulate a decoder delivering the frame just before the chapter.
    await player.evaluate(async (e: HTMLMediaElement, start) => {
      const done = new Promise((resolve) => e.addEventListener('seeked', resolve, { once: true }))
      e.currentTime = start - 0.025
      await done
    }, starts[shuffled])
    await expect(current).toHaveText(credit!)
    await list.getByLabel('Previous track').tap()
    await expect(current).toContainText(artists[0])
    await list.locator('li').nth(3).getByRole('button').tap()
    await expect(current).toContainText(artists[3])
    await phone.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).tap()
    await phone.getByTestId('play-solo').tap()
    await phone.getByTestId('start-solo').tap()
    await settings.tap()
    await expect(current).toContainText(artists[3])
    await expect
      .poll(() => player.evaluate((e: HTMLMediaElement) => !e.paused && e.currentTime > 411.4))
      .toBe(true)
    await phone.reload()
    await settings.tap()
    await expect(list.getByLabel('Shuffle')).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toEqual([])
  } finally {
    await phone.close()
    await game.close()
  }
})
