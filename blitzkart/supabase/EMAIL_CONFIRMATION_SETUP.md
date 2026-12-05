# BlitzKart email confirmation setup

The application sends new registrations through the existing Supabase Auth email/password provider. The confirmation callback verifies Supabase's generated token hash on the server and stores the returned session in the existing Supabase SSR cookies.

## Hosted Supabase project settings

Apply these settings to the existing BlitzKart Supabase project before deploying:

1. In **Authentication → URL Configuration**, set **Site URL** to `https://blitzkart.store`.
2. Add `https://blitzkart.store/auth/callback` to the **Redirect URLs** allow list.
3. In **Authentication → Providers → Email**, enable **Confirm email**.
4. In **Authentication → Email Templates → Confirm signup**, set the subject to `Verify your BlitzKart email` and replace the template body with [`templates/confirm-signup.html`](templates/confirm-signup.html).
5. Keep `{{ .RedirectTo }}` and `{{ .TokenHash }}` intact in the template. Supabase supplies the one-use confirmation token; customers click a link and never enter a code.
6. If a custom SMTP provider is configured, make sure it sends this template and does not rewrite or track confirmation links.

The production application always sends registrations to `https://blitzkart.store/auth/callback`. Local development uses `NEXT_PUBLIC_SITE_URL` (default `http://localhost:3000`); that development URL is not used in production.

Because the production site canonicalizes `blitzkart.store` to `www.blitzkart.store`, the existing Supabase SSR cookie is scoped to `.blitzkart.store` in production. This lets the verified session survive the canonical host redirect after Supabase confirms the link.

## Deployment environment

Set the existing public Supabase values in the production deployment:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL=https://www.blitzkart.store` (the website's canonical host; auth confirmation is explicitly pinned to the apex callback above)

Keep `SUPABASE_SERVICE_ROLE_KEY` server-only. It is not needed by the confirmation callback and must never be exposed to browser code.

## Confirmation behavior

- Registration sends Supabase `emailRedirectTo` to the production callback.
- The branded template links to the callback with Supabase's generated `TokenHash`.
- `/auth/callback` first displays a confirmation button without consuming the one-time token. The button POST calls Supabase `verifyOtp` on the server, rejects invalid, expired, or already-used tokens, and establishes the normal Supabase session. This avoids email link scanners consuming the token during an automatic GET preview.
- Successful verification redirects to `/auth/verified`; invalid links show a retry/sign-in state.
- Customer account, checkout, cart, order/payment, wishlist, and admin routes reject a session whose Supabase user has no `email_confirmed_at` value.

## Required production smoke test

After applying the hosted settings, use a dedicated test email address to register, open the received email, click **Confirm My Email**, verify the success screen, and sign in. Also try an expired or reused link and confirm it shows the invalid-link state. This workspace has no connected Supabase credentials, so the hosted project settings and Gmail delivery must be verified in the existing project before release.
