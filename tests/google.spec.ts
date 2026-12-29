import { test, expect, type Page, type BrowserContext } from '@playwright/test'
import { generateKeyPairSync, sign } from 'node:crypto'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import { createGameServer } from '../apps/server/src/server'
import { presetConfig } from '../packages/config/src/index'

const phone = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: 'reduce' as const,
}
const accountEmail = 'localplayer@gmail.com'
const accountPassword = 'disposable local fixture'
const client = 'browser-test.apps.googleusercontent.com'
const fixture = generateKeyPairSync('rsa', { modulusLength: 2048 })
const base64 = (data: object) => Buffer.from(JSON.stringify(data)).toString('base64url')

async function capture(p: Page, name: string) {
  const dir = process.env.CAPTURE_DIR
  if (!dir) return
  mkdirSync(dir, { recursive: true })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: dir + '/' + name + '.png' })
}

// Exercise the OAuth popup, real callback and account API without leaving loopback.
// An ephemeral key signs the test issuer's response. There is no test login route.
async function localProvider(path: string) {
  const reservation = createServer().listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  if (!address || typeof address === 'string') throw Error('No local address')
  const url = 'http://127.0.0.1:' + address.port
  await new Promise<void>((resolve) => reservation.close(() => resolve()))
  const env = process.env
  let server: ReturnType<typeof createGameServer>
  try {
    process.env = {
      ...env,
      PUBLIC_API_URL: url,
      GOOGLE_CLIENT_ID: client,
      GOOGLE_CLIENT_SECRET: 'local-test',
      RESEND_API_KEY: '',
      ACCOUNT_EMAIL_FROM: '',
    }
    server = createGameServer(path)
  } finally {
    process.env = env
  }
  server.http.listen(address.port, '127.0.0.1')
  await once(server.http, 'listening')
  const original = globalThis.fetch
  let nonce = ''
  globalThis.fetch = async (input) => {
    const endpoint = String(input)
    if (endpoint === 'https://www.googleapis.com/oauth2/v3/certs')
      return Response.json({
        keys: [{ ...fixture.publicKey.export({ format: 'jwk' }), kid: 'fixture', use: 'sig', alg: 'RS256' }],
      })
    if (endpoint !== 'https://oauth2.googleapis.com/token') throw Error('Unexpected provider call')
    const iat = Math.floor(Date.now() / 1000)
    const body =
      base64({ alg: 'RS256', kid: 'fixture' }) +
      '.' +
      base64({
        email: 'local.player@gmail.com',
        sub: 'test-account',
        iss: 'https://accounts.google.com',
        aud: client,
        iat,
        exp: iat + 240,
        nonce,
        email_verified: true,
      })
    return Response.json({
      id_token: body + '.' + sign('RSA-SHA256', Buffer.from(body), fixture.privateKey).toString('base64url'),
    })
  }
  return {
    url,
    async intercept(context: BrowserContext) {
      await context.route('https://accounts.google.com/**', async (route) => {
        const query = new URL(route.request().url()).searchParams
        expect(query.get('redirect_uri')).toBe(url + '/account/providers/google/callback')
        nonce = query.get('nonce')!
        const callback = new URL(query.get('redirect_uri')!)
        callback.searchParams.set('state', query.get('state')!)
        callback.searchParams.set('code', 'fixture')
        await route.fulfill({ status: 302, headers: { location: callback.href } })
      })
    },
    async close() {
      globalThis.fetch = original
      await server.close()
    },
  }
}

test('Google signup chooses a username and a desktop retrieves the phone’s private JSON', async ({
  browser,
}, info) => {
  const game = await localProvider(info.outputPath('google.sqlite'))
  const p = await browser.newPage(phone)
  const desktop = await browser.newPage({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' })
  try {
    for (const page of [p, desktop]) await game.intercept(page.context())
    await p.goto(game.url)
    await p.getByTestId('account-open').tap()
    await p.getByTestId('account-register').tap()
    await expect(p.getByText('Sign up with Google')).toBeVisible()
    await capture(p, 'signup')
    await p.getByText('Sign up with Google').tap()
    await p.getByLabel('Custom username').fill('Mesa')
    await capture(p, 'username')
    await p.getByText('Create my account').tap()
    await p.getByTestId('tab-Friends').tap()
    await expect(p.getByText('Mesa', { exact: true })).toBeVisible()
    await p.getByText('Done', { exact: true }).tap()
    await p.getByTestId('game-options').tap()
    await p.locator('summary').filter({ hasText: 'Testing & saved presets' }).tap()
    const setup = { config: { ...presetConfig('sandbox'), maxPlayers: 8 }, seed: 'sample seed' }
    await p.getByLabel('Or paste JSON').fill(JSON.stringify(setup))
    await p.getByRole('button', { name: 'Import JSON' }).tap()
    await expect(p.getByTestId('game-preset')).toHaveValue('sandbox')
    await p.locator('summary').filter({ hasText: 'My presets' }).tap()
    await p.getByLabel('Account preset name').fill('Game night')
    await p.getByText('Save to account', { exact: true }).tap()
    await expect(p.getByText('Saved to your account.')).toBeVisible()
    await capture(p, 'saved-phone')
    const latest = p.waitForResponse(
      (r) => r.url().endsWith('/account/presets') && r.request().postDataJSON()?.type === 'latest',
    )
    await p.getByTestId('apply-options').tap()
    expect((await latest).ok()).toBe(true)
    await p.getByTestId('account-open').tap()
    await p.getByTestId('account-logout').tap()
    await p.getByText('Continue as guest').tap()
    await p.getByTestId('game-options').tap()
    await expect(p.getByTestId('game-preset')).toHaveValue('classic')
    await expect(p.getByText('Game night')).toHaveCount(0)
    await desktop.goto(game.url)
    await desktop.getByTestId('account-open').click()
    await desktop.getByText('Continue with Google').click()
    await desktop.getByText('Done', { exact: true }).click()
    await desktop.getByTestId('game-options').click()
    await desktop.locator('summary').filter({ hasText: 'My presets' }).click()
    await expect(desktop.getByText('Last applied settings', { exact: true })).toBeVisible()
    await desktop.getByText('Game night', { exact: true }).click()
    await expect(desktop.getByTestId('max-players')).toHaveValue('8')
    await expect(desktop.getByLabel('Random seed', { exact: true })).toHaveValue('sample seed')
    await capture(desktop, 'saved-desktop')
    desktop.once('dialog', (dialog) => dialog.accept())
    await desktop.getByLabel('Delete account preset Game night').click()
    await expect(desktop.getByText('Game night', { exact: true })).toHaveCount(0)
  } finally {
    await Promise.all([p.close(), desktop.close()])
    await game.close()
  }
})

test('a password account can link a dotted Gmail spelling without losing its nickname or presets', async ({
  browser,
}, info) => {
  const game = await localProvider(info.outputPath('link.sqlite'))
  const p = await browser.newPage(phone)
  try {
    await game.intercept(p.context())
    await p.goto(game.url)
    await p.getByTestId('account-open').tap()
    await p.getByTestId('account-register').tap()
    await p.getByTestId('account-email').fill(accountEmail)
    await p.getByTestId('account-password').fill(accountPassword)
    await p.getByTestId('account-submit').tap()
    await p.getByTestId('tab-Friends').tap()
    await p.getByTestId('social-profile').tap()
    await p.getByTestId('profile-nickname').fill('Orchard')
    await p.getByTestId('profile-save').tap()
    await expect(p.getByText('Orchard', { exact: true })).toBeVisible()
    await p.getByText('Done', { exact: true }).tap()
    await p.getByTestId('game-options').tap()
    await p.locator('summary').filter({ hasText: 'My presets' }).tap()
    await p.getByLabel('Account preset name').fill('Before Google')
    await p.getByText('Save to account', { exact: true }).tap()
    await expect(p.getByText('Saved to your account.')).toBeVisible()
    await p.getByLabel('Save this setup as my last applied settings').uncheck()
    await p.getByTestId('apply-options').tap()
    await p.getByTestId('account-open').tap()
    await p.getByTestId('account-logout').tap()
    await p.getByText('Continue with Google').tap()
    await expect(p.getByLabel('King Oil password')).toBeVisible()
    await capture(p, 'link-account')
    await p.getByLabel('King Oil password').fill(accountPassword)
    await p.getByText('Link Google and sign in').tap()
    await p.getByTestId('tab-Connections').tap()
    await expect(p.getByText('Google linked')).toBeVisible()
    await p.getByTestId('tab-Friends').tap()
    await expect(p.getByText('Orchard', { exact: true })).toBeVisible()
    await p.getByText('Done', { exact: true }).tap()
    await p.getByTestId('game-options').tap()
    await p.locator('summary').filter({ hasText: 'My presets' }).tap()
    await expect(p.getByText('Before Google', { exact: true })).toBeVisible()
    await expect(p.getByText('Last applied settings', { exact: true })).toHaveCount(0)
  } finally {
    await p.close()
    await game.close()
  }
})
