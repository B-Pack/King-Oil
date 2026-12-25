# Google sign-in and Steam friends

Guests, email sign-in and friend codes work independently of these integrations. The server checks its provider settings at startup. With the settings empty, it makes no requests to Google or Steam. **Account & history → Connections** shows which services are available.

## For players

- To use an existing King Oil account, sign in normally, open **Connections** and choose **Link Google**. Choose the same email address as your King Oil account. Matching email addresses alone never merge accounts.
- **Continue with Google** signs in to an already linked account. For new players a verified Gmail or Google Workspace address can create an account directly. With another email provider, register by email first and link Google afterwards.
- For Google-only accounts, set a password through **Forgot password?** before unlinking Google. This requires the operator to have [configured email delivery](ACCOUNTS.md#email-verification-and-recovery). Unlinking disables new sign-ins through Google. Sign out on shared devices.
- To connect Steam, sign in to King Oil and choose **Link Steam**. Steam confirms your identity. Linking alone leaves friend discovery off. Steam does not grant access to your game account.
- To find people you know, enable **Let Steam friends find me**, then choose **Find Steam friends**. King Oil requests your Steam friend list only on demand. Matches must also have opted in. The result shows only a King Oil nickname and friend code. **Send request** starts a normal friend request. You can search once per minute. Steam may refuse access to a private list. In that case use a friend code.
- Turning off discovery removes you from future matches. Unlinking Steam also deletes the stored Steam association. Existing King Oil friendships and requests stay in place until you manage them in Friends.

Sign-in opens a separate window. Allow pop-ups for the game. If your browser separates the windows, type the eight-digit number from the verification window into the original King Oil tab. Never send it to another person. The attempt expires after five minutes or a server restart. Close the window and start again if necessary.

## Server setup

Use separate test and production services. Set the following in the **server** environment. Keep all secrets out of Git, browser builds, logs and shared Compose output.

| Setting                                    | Purpose                                                                                                         |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_API_URL`                           | Canonical API origin, for example `https://oil-api.packfam.ca`. Must match the browser's configured API origin. |
| `ALLOWED_ORIGINS` or `PUBLIC_WEB_URL`      | Exact trusted frontend origin, for example `https://oil.packfam.ca`.                                            |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Both required for Google sign-in and linking.                                                                   |
| `STEAM_LINK_ENABLED`                       | Set to `true` to enable Steam linking.                                                                          |
| `STEAM_WEB_API_KEY`                        | Enables optional friend discovery when Steam linking is enabled.                                                |

1. Use HTTPS for both origins in production. Loopback HTTP is limited to local development. Route both POST and callback GET requests under `/account/` to the same API process. Disable caching and redact callback queries and request bodies at the proxy.
2. Configure a **Web application** OAuth client and consent screen using [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect). Register the exact redirect URI `https://oil-api.packfam.ca/account/providers/google/callback` for the production origin. Use the corresponding API URL on test systems. The app requests only OpenID and email.
3. Steam linking uses [Steam OpenID](https://partner.steamgames.com/doc/features/auth#website) and returns to `/account/providers/steam/callback` under the API origin. For discovery, review Valve’s [key requirements](https://partner.steamgames.com/doc/webapi_overview/auth), [friend list endpoint](https://partner.steamgames.com/doc/webapi/ISteamUser#GetFriendList) and applicable terms before enabling the API key. No Steamworks overlay is required.
4. Restart with the desired settings and verify with controlled test accounts. Check that disabled providers disappear, an existing email must link explicitly, cancellation leaves guest play available, a private Steam list fails gracefully, and two consenting friends can send a request. Keep access to email recovery before disabling a login provider.

## Verification and data handling

The initiating browser holds a random challenge, separate from the public redirect state. The callback sends a short-lived proof only to the trusted frontend origin. The original tab must supply both values. For linking, the original authenticated account session must still be valid. The callback is single-use and the final step permits five incorrect codes. Outstanding attempts are bounded and live only in one server process. Multiple replicas would need shared state and rate limits.

Google uses the authorization code flow with PKCE and a nonce. The server verifies Google's signed ID token, issuer, audience, age and verified email, then identifies a linked user by stable Google subject. Steam assertions require signed identity and callback fields, a recent nonce and direct confirmation from Steam. The server sends the Steam API key in an HTTP header.

SQLite stores linked provider subjects and the Steam discovery preference. Account email and session records follow the [account rules](ACCOUNTS.md). Protect backups accordingly. The game stores no Google access token, Steam password or imported Steam friend list. Matching excludes both directions of blocking, existing friendships and pending requests. Results are limited to 50 suggestions.

Run `pnpm exec vitest run apps/server/src/providers.test.ts` for local integration checks. The tests use a disposable signing key, simulated provider responses and a local HTTP server. Live credentials and external account access are unnecessary.
