# BlitzKart

BlitzKart is a Next.js storefront and operations console backed by Supabase. The project starts with an empty catalogue and no seeded customers, orders, reviews, stock, promotions, or analytics.

## Requirements

- Node.js 20 or newer
- pnpm
- Supabase project
- Razorpay and/or PayU merchant account for online checkout
- HTTPS for production callbacks and webhooks

## Local setup

1. Install dependencies with `pnpm install`.
2. Run the SQL migrations in order from `supabase/migrations/` using the Supabase SQL editor.
3. Copy `.env.example` to `.env.local` and add Supabase configuration. Keep `SUPABASE_SERVICE_ROLE_KEY` server-side.
4. Set Supabase Auth site and redirect URLs for the local app.
5. Run `pnpm dev`.
6. Register the operator account, then promote it to admin from the Supabase SQL editor:

   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'the-admin-email@example.com';
   ```

7. Open `/admin` and configure actual products, category photos, inventory, delivery PIN codes and charges before accepting orders.

Run `pnpm test:delivery` to check both enabled modes, each mode independently, both disabled, a disabled PIN, a stale selection, updated pricing and invalid method settings.

For an existing database that already ran migrations `0001`–`0003`, run migrations `0004` through `0020` in numeric order in the Supabase SQL Editor. Migration `0010_live_admin_dual_delivery_recovery.sql` adds separate Blitz and Standard delivery switches, per-PIN prices and ETAs, order delivery snapshots, default-address selection, and a private admin-only change signal for Realtime updates. Migration `0011_checkout_fee_management.sql` adds server-validated checkout fee settings and immutable fee snapshots on orders. Migration `0012_delivery_operating_hours.sql` adds global weekly delivery schedules, per-PIN schedule overrides, temporary pauses, Asia/Kolkata availability checks, and a final database trigger that rejects orders outside configured hours. Migration `0013_admin_order_notifications.sql` adds a durable admin-only notification inbox and realtime alerts for new orders, customer requests and support requests. Migration `0014_returns_reviews_razorpay_refunds.sql` adds return photos, refund tracking and Razorpay refund webhooks. Migration `0015_admin_notification_target_paths.sql` permits request and support notification links so their database triggers do not roll back submissions. Migration `0016_admin_web_push.sql` stores private push subscriptions for authorized admin devices. Migrations `0017`–`0019` add admin-created orders and returns, return/refund progress synchronization, and customer wishlist storage. Migration `0020_homepage_promotion_banner_fields.sql` adds admin-managed homepage banner images, CTA labels, ordering, and their public image bucket. Run every migration in order for a new database. Apply all migrations before deploying code that depends on them.

After applying migration `0010`, open `/admin/pincodes` and configure each verified PIN code. Both delivery modes start disabled. The configured defaults are ₹65 for Blitz Delivery (`Same Day`) and ₹50 for Standard Delivery (`2–4 Days`); confirm real fulfilment before enabling a mode or retaining an ETA. Admin pages listen to Supabase Realtime and also refresh every 30 seconds as a connection fallback.

After applying migration `0011`, open `/admin/checkout-fees` to manage packaging, platform and handling fees. Packaging is preset to ₹5, while all three fees start disabled so no new fee is charged until an administrator enables it. New checkout quotes and order creation read fee settings from Supabase; the order RPC recalculates charges and snapshots the amounts. Changes apply to new orders only. Run `pnpm test:checkout-fees` to check fee switches, configured amounts, discounts, delivery modes and product-specific delivery charges.

After applying migration `0012`, open `/admin/delivery-hours` to configure each delivery method's weekly schedule, global enable switch, temporary pause and optional per-PIN schedule overrides. Defaults are Blitz Delivery 10:00 AM–10:00 PM every day and Standard Delivery 24/7 for order placement. The existing per-PIN serviceability switches still default off and must be enabled separately only for locations you serve. Customer availability is checked by the server in Asia/Kolkata, refreshed every 15 seconds while checkout is open, and checked again in the order database transaction. Changes affect new orders; existing delivery snapshots stay unchanged. Run `pnpm test:delivery-hours` to check the local-time boundaries, switches, pauses, overrides, weekly closures and overnight schedules.

After applying migration `0013`, administrators can use the bell in the admin top bar to review new live orders, cancellation/return/exchange/account-deletion requests, and support messages. To enable push alerts on a device, generate a key pair with `pnpm exec web-push generate-vapid-keys`, then set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT=mailto:blitzkart2026@gmail.com` in the server environment. Keep the private key server-only. Apply migration `0016_admin_web_push.sql`, deploy over HTTPS, sign in as an admin on each device, open the notification bell, and select **Enable on this device**. New order, customer-request, and support events then send system notifications even when the dashboard is closed. On iPhone/iPad, add BlitzKart to the Home Screen, open that installed web app, and enable notifications there. Each device needs its own opt-in; the existing admin inbox still updates live while the dashboard is open.

For password recovery, add `https://www.blitzkart.store/reset-password` to Supabase Auth → URL Configuration → Redirect URLs, and use the production HTTPS site URL. BlitzKart uses Supabase's native email recovery flow; no custom OTP flow is installed. Header delivery location follows the signed-in customer's saved default address. In `/account/addresses`, use **Make default** to choose which saved PIN is shown.

The header location picker also supports **Detect my location**. It requests browser geolocation only after the customer clicks the button, then sends the coordinates to `/api/location/reverse-geocode`; coordinates are not stored. To enable reverse geocoding, add the server-only `GOOGLE_GEOCODING_API_KEY` environment variable in local `.env.local` and the production host. Enable the Google Geocoding API for that key and restrict the key to that API; never use a `NEXT_PUBLIC_` prefix. If the key is absent, permission is denied, or Google cannot verify an Indian six-digit PIN, customers can enter the PIN manually. Detected PINs still pass through `/api/delivery-availability` and the existing serviceability/schedule checks before they are saved. Production geolocation requires HTTPS.

Production page requests to `https://blitzkart.store` redirect to `https://www.blitzkart.store` so password recovery's PKCE verifier cookie and the Supabase redirect use the same host. API requests are not redirected. Customers should open the latest recovery email link in the same browser they used to request it.

If the homepage catalogue fails after a code deployment, verify the Supabase URL and anon key in Vercel and confirm the migrations are applied. The storefront can still read the legacy product schema while migration `0006` is pending, but product-specific fee management and checkout require that migration. Sales-based home sections also require the server-only service-role key; they stay hidden when that access is unavailable.

## Payment providers

The older standalone UPI gateway integration has been removed. Checkout supports Razorpay Standard Checkout and PayU Hosted Checkout. Configure one or both providers using server-side variables in `.env.local` or Vercel project settings:

```dotenv
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
RAZORPAY_ENVIRONMENT=live

PAYU_KEY=
PAYU_SALT=
PAYU_ENVIRONMENT=live
```

Use `test` mode with test credentials only outside production. Test checkout is rejected in production. Secrets never use the `NEXT_PUBLIC_` prefix.

Register these public HTTPS webhook/callback endpoints with the respective providers:

- Razorpay webhook: `https://YOUR_BLITZKART_HOST/api/payments/razorpay/webhook` (subscribe to `payment.captured` and `order.paid`)
- PayU server notification: `https://YOUR_BLITZKART_HOST/api/payments/payu/webhook`
- PayU success/failure/cancel return URL: `https://YOUR_BLITZKART_HOST/api/payments/payu/return`

Razorpay signatures and captured amounts are checked server-side. PayU response hashes and transaction status are checked server-side before orders become paid. Provider redirects alone never mark an order paid. Register webhook secrets exactly as configured in Vercel and the provider dashboard.

## WhatsApp order alerts

BlitzKart can send an outbound WhatsApp alert to the store operator after a live Razorpay or PayU checkout session is successfully initialized. The message says **Payment pending**; it confirms that checkout was created, not that payment succeeded. WhatsApp delivery is best-effort and cannot interrupt checkout.

In WhatsApp Manager, create and wait for approval of a Utility template named `blitzkart_admin_new_order`, with this exact body and six positional text variables:

```text
New BlitzKart checkout {{1}}. Customer: {{2}}. Phone: {{3}}. Total: {{4}}. Payment status: {{5}}. Delivery PIN: {{6}}.
```

In Vercel → Project → Settings → Environment Variables, add:

```dotenv
WHATSAPP_ACCESS_TOKEN=your_server_side_system_user_token
WHATSAPP_PHONE_NUMBER_ID=your_cloud_api_phone_number_id
WHATSAPP_ADMIN_PHONE=919876543210
WHATSAPP_ORDER_TEMPLATE=blitzkart_admin_new_order
WHATSAPP_ORDER_TEMPLATE_LANGUAGE=en_US
```

Use the phone number ID shown for the Cloud API sender (not the displayed phone number) and your own alert-recipient number in international format. Set the language code to the exact locale of the approved template. Keep the access token private and server-side; never use a `NEXT_PUBLIC_` variable. The sending token needs WhatsApp Business Messaging permission. If the Meta app is still in development mode, add/verify the recipient as an allowed test number; production use also requires the WhatsApp sender and Meta app to be properly set up for live messaging.

For outbound alerts, leave Meta's **Callback URL** blank; it configures an inbound webhook for Meta to call your server with verification and event requests. BlitzKart's order alert sender does not need that webhook. Only configure a Callback URL if you separately add an HTTPS webhook receiver for incoming messages or delivery-status events. [Meta's send API uses the WhatsApp phone number ID and a template message](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/); [Meta's webhook setup is for receiving HTTPS verification and event requests](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/).

## Admin and fulfilment

Admin routes check the authenticated user's `admin_users` record server-side. Supabase RLS protects personal and operational data. Product and category photos use admin-authorized signed uploads to Supabase Storage. Products support one main photo and up to five gallery photos.

Delivery is in manual mode. Admins can enter provider-issued references and update delivery status; customers can view those updates in order tracking. Migration `0008` imports the 76 assigned Delhi PIN codes from the supplied directory; none of the PINs is automatically serviceable. After applying migration `0010`, open `/admin/pincodes` to enable Blitz or Standard independently and confirm fees, minimums and realistic fulfilment estimates before taking orders. The mode defaults are ₹65 / `Same Day` and ₹50 / `2–4 Days`, and remain disabled until configured by an administrator. The system rejects PIN codes outside the supplied Delhi directory. Optional per-item delivery charges can be set on each product; leave them blank to charge no product-specific fee.

Customers can submit cancellation requests before dispatch, return/exchange requests for delivered orders, support messages, and account deletion requests. Admins can review those requests in `/admin/requests`. Cancellation is blocked once an order is out for delivery. Verified product ratings can be added to paid, delivered purchases. Return/exchange WhatsApp contact links go only to +91 8506006599.

The configured customer support details supplied by the business owner are +91 9870423636, +91 8506006599, and blitzkart2026@gmail.com. Confirm these channels are monitored before launch.

## Environment variables

| Variable | Use | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser Supabase access with RLS | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side checkout, verification, uploads and reporting | Yes |
| `RAZORPAY_KEY_ID` | Razorpay Checkout public key identifier | No |
| `RAZORPAY_KEY_SECRET` | Razorpay API and payment signature verification | Yes |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook verification | Yes |
| `RAZORPAY_ENVIRONMENT` | `live` or `test` | No |
| `PAYU_KEY` | PayU merchant key | Treat as sensitive |
| `PAYU_SALT` | PayU hash and API signing | Yes |
| `PAYU_ENVIRONMENT` | `live` or `test` | No |
| `WHATSAPP_ACCESS_TOKEN` | Meta WhatsApp Cloud API sender token | Yes |
| `WHATSAPP_PHONE_NUMBER_ID` | Cloud API sender phone number ID | No |
| `WHATSAPP_ADMIN_PHONE` | Alert recipient in international digits | Private configuration |
| `WHATSAPP_ORDER_TEMPLATE` | Approved template name | No |
| `WHATSAPP_ORDER_TEMPLATE_LANGUAGE` | Approved template locale, e.g. `en_US` | No |
| `NEXT_PUBLIC_SITE_URL` | Public HTTPS BlitzKart URL | No |
| `GOOGLE_GEOCODING_API_KEY` | Server-side Google reverse-geocoding key for Detect my location | Yes |

Never commit `.env.local`, Supabase service-role credentials, Razorpay secrets, PayU salt, WhatsApp access tokens, or webhook signing secrets.

## Data and launch state

No demo catalogue, customer, order, discount, rating, review or chart is seeded. Product data, metrics and promotions come from real database records. The only imported operational directory data are the 76 PIN/locality records supplied with this task; all are disabled until an administrator confirms them. Review privacy, terms and return policy copy for the operating business before launch. The guest contact form requires migration `0005`; it stores messages in the admin support queue and rate limits submissions using a keyed, non-reversible network identifier.
