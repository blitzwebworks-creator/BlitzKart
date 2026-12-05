# BlitzKart email confirmation setup

The application sends new registrations through the existing Supabase Auth email/password provider. The Supabase-generated confirmation link redirects to the server callback, which exchanges the one-use PKCE authorization code and stores the session in the existing Supabase SSR cookies.

## Hosted Supabase project settings

Apply these settings to the existing BlitzKart Supabase project before deploying:

1. In **Authentication → URL Configuration**, set **Site URL** to `https://blitzkart.store`.
2. Add `https://blitzkart.store/auth/callback` to the **Redirect URLs** allow list.
3. Keep `https://www.blitzkart.store/reset-password` in **Redirect URLs** for password recovery.
4. In **Authentication → Providers → Email**, enable **Confirm email**.
5. In **Authentication → Email Templates → Confirm signup**, set the subject to `Verify your BlitzKart email` and replace the template body with [`templates/confirm-signup.html`](templates/confirm-signup.html).
6. Use the supplied `{{ .ConfirmationURL }}` link in the confirmation template. Do not build a token URL manually. Supabase supplies and verifies its one-use confirmation token, then redirects to the allow-listed callback with the PKCE authorization code.
7. If a custom SMTP provider is configured, make sure it sends these templates and does not rewrite or track authentication links.

The production application always sends registrations to `https://blitzkart.store/auth/callback`. Local development uses `NEXT_PUBLIC_SITE_URL` (default `http://localhost:3000`); that development URL is not used in production.

**Important sign-in check:** when **Confirm email** is off, Supabase marks new email accounts confirmed automatically, so the app cannot tell that a person skipped the email. Enabling the setting prevents new accounts from signing in before confirmation; it does not undo confirmation for accounts Supabase already marked confirmed. After changing this setting, verify the behavior with a new test email address.

Because the production site canonicalizes `blitzkart.store` to `www.blitzkart.store`, the existing Supabase SSR cookie is scoped to `.blitzkart.store` in production. This lets the verified session survive the canonical host redirect after Supabase confirms the link.

## Deployment environment

Set the existing public Supabase values in the production deployment:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL=https://www.blitzkart.store` (the website's canonical host; auth confirmation is explicitly pinned to the apex callback above)

Keep `SUPABASE_SERVICE_ROLE_KEY` server-only. It is not needed by the confirmation callback and must never be exposed to browser code.

## Confirmation behavior

- Registration sends Supabase `emailRedirectTo` to the production callback.
- The branded template links directly to Supabase's generated `{{ .ConfirmationURL }}`. On successful Supabase verification, the PKCE flow returns to `/auth/callback?code=...`.
- `/auth/callback` exchanges the authorization code with the existing server Supabase client using `exchangeCodeForSession`. The callback does not render or log the code and redirects to a clean success or failure URL.
- PKCE uses the verifier cookie created during sign-up. The confirmation link should be opened in the same browser that was used to register. Invalid, expired, reused, or missing-verifier links go to the retry state.
- Successful verification redirects to `/auth/verified`; invalid links show a retry/sign-in state.
- Customer account, checkout, cart, order/payment, wishlist, and admin routes reject a session whose Supabase user has no `email_confirmed_at` value.
- Password sign-in also rejects an unconfirmed Supabase user and clears any local provisional session. The resend controls report whether Supabase accepted the resend request or returned an error/rate limit; acceptance does not guarantee inbox delivery.

## Required production smoke test

After applying the hosted settings and uploading the confirmation template, use a new test email address to register, open the received email in the same browser, click **Confirm My Email**, verify the success screen, and sign in. Also try an expired or reused link and confirm it shows the invalid-link state. Accounts previously auto-confirmed while **Confirm email** was disabled remain confirmed in Supabase; they are not a valid test of the setting. Hosted settings and inbox delivery must be verified in the existing project before release.

For password recovery, the production form sends reset links to `https://www.blitzkart.store/reset-password`; keep that exact URL in the Redirect URLs allow list. The Supabase **Site URL** should be the site root, `https://blitzkart.store`, rather than a page URL. A successful request shows a neutral inbox message; redirect, rate-limit, email-delivery, missing-configuration, and network errors are surfaced with specific next steps without revealing whether an account exists. If Supabase reports an email-delivery failure, check the project's Auth email settings and SMTP provider; application code cannot deliver mail when the hosted provider is unavailable or restricted.
