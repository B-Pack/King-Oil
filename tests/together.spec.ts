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

test('a second player sees the rematch invitation and returns to the same lobby', async ({
  browser,
}, info) => {
  const path = info.outputPath('rematch.sqlite')
  const store = new Store(path)
  const {
    game: { code },
  } = store.access({ type: 'create', publicCash: false })
  // Use a completed two-player fixture with its stable actor IDs, keeping the
  // real session secrets issued by the disposable server.
  const completed = playthrough(2, false, 1)
  const seats = completed.seats.map(({ name, colour, id }) => {
    const { actor, token } = store.access({ type: 'join', code, name, colour })
    return { actor, seatId: id, token }
  })
  store.close()
  const db = new DatabaseSync(path)
  db.prepare('UPDATE rooms SET snapshot=? WHERE code=?').run(JSON.stringify({ ...completed, code }), code)
  for (const { actor, seatId } of seats)
    db.prepare('UPDATE credentials SET actor=? WHERE room=? AND actor=?').run(seatId, code, actor)
  db.close()
  const game = await serve(path)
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
