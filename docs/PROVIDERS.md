# Google sign-in and Steam friends

Guests, email sign-in and friend codes work independently of these integrations. The server checks its provider settings at startup. With the settings empty, it makes no requests to Google or Steam. **Account & history → Connections** shows which services are available.

## For players

- **New players** can choose **Sign up with Google** under Create account or **Continue with Google** under Sign in. Choose a Google account and enter a custom King Oil username (1–24 characters). This is the nickname friends see. You can change it in Edit profile. You do not need a King Oil password. For a Google account using an external mailbox outside Gmail or Google Workspace, confirm the additional eight-digit code sent by King Oil. This requires [email delivery](ACCOUNTS.md#email-verification-and-recovery).
- **Already play by email?** Choose **Continue with Google** with the same address and confirm your existing King Oil password once. Alternatively, while signed in, open **Connections → Link Google** and choose that same address. Both methods keep the original username, history, friends, seats and [account presets](EXPANSION.md#account-presets). You can still sign in by password. If you forgot it, use password recovery first.
- **Returning players** can sign in directly through the linked Google account. King Oil recognizes [Gmail aliases](ACCOUNTS.md#matching-your-email) and keeps the spelling already on your profile. It never moves a Google identity between profiles. A matching email or nickname alone never grants access.
- For Google-only accounts, set a password through **Forgot password?** before unlinking Google. This requires the operator to have [configured email delivery](ACCOUNTS.md#email-verification-and-recovery). Unlinking disables new sign-ins through Google. Sign out on shared devices.
- To connect Steam, sign in to King Oil and choose **Link Steam**. Steam confirms your identity. Linking alone leaves friend discovery off. Steam does not grant access to your game account.
- To find people you know, enable **Let Steam friends find me**, then choose **Find Steam friends**. King Oil requests your Steam friend list only on demand. Matches must also have opted in. The result shows only a King Oil nickname and friend code. **Send request** starts a normal friend request. You can search once per minute. Steam may refuse access to a private list. In that case use a friend code.
- Turning off discovery removes you from future matches. Unlinking Steam also deletes the stored Steam association. Existing King Oil friendships and requests stay in place until you manage them in Friends.

Sign-in opens a separate window. Allow pop-ups for the game. If your browser separates the windows, type the eight-digit number from the verification window into the original King Oil tab. Never send it to another person. The attempt expires after five minutes or a server restart. Close the window and start again if necessary.

## Server setup

Use separate test and production services. Set the following in the **server** environment. Keep all secrets out of Git, browser builds, logs and shared Compose output.

| Setting                                    | Purpose                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_API_URL`                           | Canonical API origin, for example `https://oil.packfam.ca`. Must match the browser's configured API origin. |
| `ALLOWED_ORIGINS` or `PUBLIC_WEB_URL`      | Exact trusted frontend origin, for example `https://oil.packfam.ca`.                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Both required for Google sign-in and linking.                                                                   |
| `STEAM_LINK_ENABLED`                       | Set to `true` to enable Steam linking.                                                                          |
| `STEAM_WEB_API_KEY`                        | Enables optional friend discovery when Steam linking is enabled.                                                |

1. Use HTTPS for both origins in production. Loopback HTTP is limited to local development. Route both POST and callback GET requests under `/account/` to the same API process. Disable caching and redact callback queries and request bodies at the proxy.
2. For [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), follow the [hosted game steps](#enabling-google-on-the-hosted-game). Use the corresponding API URL on test systems.
3. Steam linking uses [Steam OpenID](https://partner.steamgames.com/doc/features/auth#website) and returns to `/account/providers/steam/callback` under the API origin. For discovery, review Valve’s [key requirements](https://partner.steamgames.com/doc/webapi_overview/auth), [friend list endpoint](https://partner.steamgames.com/doc/webapi/ISteamUser#GetFriendList) and applicable terms before enabling the API key. No Steamworks overlay is required.
4. Restart with the desired settings and verify with controlled test accounts. Check that disabled providers disappear, an existing email must link explicitly, cancellation leaves guest play available, a private Steam list fails gracefully, and two consenting friends can send a request. Keep access to email recovery before disabling a login provider.

### Enabling Google on the hosted game

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), set up branding, the support contact and the audience. Choose External for public players and add your test accounts while the app is in Testing. Only the `openid` and `email` scopes are requested. Complete Google's applicable publishing steps before inviting everyone.
2. In Clients, create a **Web application** client. The game origin is `https://oil.packfam.ca`. The same origin serves the game and handles the redirect. During the [v0.8.3 switch](DEPLOYMENT.md), register the new callback before moving traffic and keep the prior callback until rollback is no longer needed. Add exactly `https://oil.packfam.ca/account/providers/google/callback` under **Authorized redirect URIs**, without a trailing slash. Use a different client for local testing.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` privately on the API server. Use restricted server secret storage. Never place these in frontend variables, Pages, chat, screenshots or the repository. Verify the actual host Compose service passes them into the server along with `PUBLIC_API_URL=https://oil.packfam.ca` and `ALLOWED_ORIGINS=https://oil.packfam.ca`. The [example Compose service](../infrastructure/compose.yaml) includes these settings. An interpolation file by itself may not pass variables into a container. Recreate the game server container when applying environment changes.
4. From a trusted terminal, check availability without sending account data.

```sh
curl -fsS -H 'Origin: https://oil.packfam.ca' -H 'Content-Type: application/json' --data '{}' https://oil.packfam.ca/account/providers
```

Expect `google: true`, `googleSignup: true` and `accountPresets: true` in the JSON. The first indicates that the server has Google credentials. A real sign-in is still necessary to validate them. Verify the web and server versions in Settings, then use a test player to register, save a named setup, sign out and load it on another device. Separately test linking an existing password account and confirm its original profile and history. If Google reports a redirect mismatch, compare the authorized URI against the **API** origin and exact callback path above. The presets feature also works without Google.

## Verification and data handling

The initiating browser holds a random challenge, separate from the public redirect state. The callback sends a short-lived proof only to the trusted frontend origin. The original tab must supply both values. A link started from Connections requires the original authenticated session to remain valid. New account and same-email prompts use a separate, single-use confirmation ticket tied to the initiating origin and the original five-minute deadline. The server takes the address and subject from the checked identity. For a signed-out player with an existing password account, the server checks the password before committing the link and login together. The callback is single-use. Five incorrect popup codes invalidate its proof. Outstanding attempts are bounded and live only in one server process. Multiple replicas would need shared state and rate limits.

Google uses the authorization code flow with PKCE and a nonce. The server verifies Google's signed ID token, issuer, audience, age and verified email, then identifies a linked user by stable Google subject. Steam assertions require signed identity and callback fields, a recent nonce and direct confirmation from Steam. The server sends the Steam API key in an HTTP header.

SQLite stores linked provider subjects and the Steam discovery preference. Account email and session records follow the [account rules](ACCOUNTS.md). Protect backups accordingly. The game stores no Google access token, Steam password or imported Steam friend list. Matching excludes both directions of blocking, existing friendships and pending requests. Results are limited to 50 suggestions.

Run `pnpm exec vitest run apps/server/src/providers.test.ts apps/server/src/accounts.test.ts` for local integration checks. Run `pnpm build` and then `pnpm test:e2e tests/google.spec.ts` to exercise registration, linking and cross-device presets in Chromium. The tests use a disposable signing key, simulated provider responses and a local HTTP server. Live credentials and external account access are unnecessary.
