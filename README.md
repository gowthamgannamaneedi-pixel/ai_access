# QuickBill

Billing for every kind of business: shops, restaurants, medical shops, clothes, electronics, salons and services. Works on a phone or a computer, and keeps working without internet.

## What it does

- **Billing**: tap a picture, scan a barcode, type or speak. Discounts, loose goods (0.250 kg) and rounding to the rupee.
- **Product photos**: found by name or barcode in Open Food Facts and Wikimedia Commons, or your own. Goods without a photo get a drawing.
- **Any business**: choose the kind when you sign up, or later under Settings. It sets the words, the units, and whether new items have stock. Each item can still differ.
- **Restaurants**: tables, takeaway, delivery, notes for the kitchen, and kitchen tickets that only show what is new or cancelled. Several people can add to one table at once.
- **Held bills**: put a bill aside and serve the next customer.
- **Payments**: cash with change, UPI QR with the exact amount, card, pay later, or a mix.
- **GST**: CGST and SGST per rate, prices with or without tax, invoice numbers per financial year, a GST report with CSV.
- **Customer credit**: who owes what, payments received, a WhatsApp reminder.
- **Stock**: low stock, expiry dates, what to reorder and what is not selling, worked out from real sales.
- **Reports**: sales, profit after costs and expenses, best sellers.
- **Offline**: bills are kept on the device and sent once the internet is back, never twice.
- **Staff**: owners see everything. Cashiers can bill, but not see costs, reports or settings.
- **Admin portal** at `/admin`: all shops with their totals, add a shop, pause one, reset an owner's password, stop sign-ups, add plan payments. English only.
- **Plans**: a free trial of 14 days, then 1 month, 1 year or 3 years.
- English, Hindi, Telugu, Tamil and Spanish. Light and dark.

## Try it

Needs Node.js 20 or newer. No database to install: it uses the `.data` folder.

```bash
npm install
npm run demo    # optional: adds an example shop for each kind of business, and an admin, and prints their logins (stop the server first)
npm start       # http://localhost:5000
npm test
```

To run the tests on a real Postgres server too, set `TEST_DATABASE_URL`. Each test makes and removes its own database.

## Put it online

Set these on the server (see `.env.example`):

| Name | |
|---|---|
| `DATABASE_URL` | Any Postgres database: Supabase, Neon, Render... |
| `JWT_SECRET` | Optional. Random text of at least 32 characters. Without it the server makes its own and keeps it in the database |
| `ALLOW_SIGNUP` | `false` stops new shops from signing up. The admin portal has a switch for this too |

Then create the tables once with `npm run migrate`, and again after each update that adds a migration. The server refuses to start while one is waiting.

- **Render**: `render.yaml` is ready.
- **Vercel**: `vercel.json` serves `client/` and runs the API from `api/index.js`. Leave the project's Root Directory empty. Connect a Postgres database under Storage, for Production only. Publishing the live site creates or updates the tables by itself, so **back up the database before you publish a new migration**.

## The admin portal

`npm run set-admin -- you@example.com` makes you an admin and prints a temporary password. Run it again if you forget the password. There is no built-in admin login.

Admins see each shop's owner, number of products and bills, and sales total, but not its bills or customers. Everything they change is kept in a log. Pausing a shop signs out its people and deletes nothing; bills still waiting on a device are sent after the shop is resumed and somebody signs in.

## Plans and payments

Prices, the length of the trial and the extra days are in `client/js/plans.js`. Set your UPI ID and WhatsApp number under "Getting paid" in the admin portal: owners then see a QR code in their Settings. QuickBill does not see UPI payments itself. When the money has arrived, open the shop in the admin portal and choose **Add payment**; the plan runs on from the last day the shop had.

After the last day a shop can bill for 3 more days. Then new bills stop until it renews. Its old bills, reports, products and backup stay open, nothing is deleted, and bills made offline are still accepted. Shops from before plans were added have no last day and stay free until an admin gives them one.

## Product photos

Packaged goods come from Open Food Facts, Open Beauty Facts and Open Products Facts. Dishes, clothes and services come from Wikimedia Commons, asked directly by the browser. Only photos with a free licence are offered. Most ask for credit, so the author and licence are saved with the photo and shown when you edit the item: keep that. The name or barcode being searched is sent to those sites; nothing else about the shop is. A small copy of the chosen photo is kept in the shop's own database.

Wikimedia Commons limits how often one address may search, and is sometimes too busy. Wait a minute and try again.

## Name and logo

`brand/` has the logo for signs, bills and shop fronts: `quickbill-logo.png` (see-through background) and `quickbill-icon.svg`. The app's own copies are in `client/assets/`.

## Moving from version 1

1. **Back up the database first.** The upgrade changes the tables and cannot be undone.
2. Set `DATABASE_URL`, and remove the old `JWT_SECRET`. It was public, so it is ignored.
3. `npm run migrate`. Products, bills and expenses move into one shop called "My shop".
4. `npm run set-owner -- you@example.com`. This prints a temporary password. Version 1 let anybody register with any role, so **all old logins are switched off**.
5. `npm run set-admin -- you@example.com` if you want the admin portal.
6. Deploy, sign in, change the password, and add your cashiers under Settings.

The upgrade also closes the database's public API to these tables. Only this server can read them.

## Layout

```
client/   the app: plain JavaScript, no build step (js/bill.js is the money maths, shared with the server)
server/   the API, migrations and scripts
api/      entry point for Vercel
test/     tests
```
