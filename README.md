# QuickBill POS, full-stack version

Point-of-sale app for small shops with a server, a database and an AI assistant.

**Live demo: https://ai-access-silk.vercel.app**

## Features

- Billing with barcode scanning
- Products, stock, sales and expenses, saved in PostgreSQL
- Sign-in with roles (JWT)
- AI assistant using Google Gemini
- Keeps working offline and sends the changes later (PWA)

## Built with

JavaScript, Node.js, Express, Supabase (PostgreSQL) and the Gemini API.

```
client/   the app          server/   REST API
schema.sql   database      api/      entry point for Vercel
```

## Run it locally

Create the tables with `schema.sql` in Supabase, set the variables from `client/.env.example` and your own Supabase and
Gemini keys in `server/.env`, then:

```bash
npm install
npm start
```
