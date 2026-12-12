# QuickBill POS, full-stack version

Point-of-sale app for small shops with a server and a database.

**Live demo: https://ai-access-silk.vercel.app**

## Features

- Billing with barcode scanning
- Products, stock, sales and expenses, saved in PostgreSQL
- Sign-in with roles (JWT)
- Store insights and simple voice commands
- Keeps working offline and sends the changes later (PWA)

## Built with

JavaScript, Node.js, Express and Supabase (PostgreSQL).

```
client/   the app          server/   REST API
schema.sql   database      api/      entry point for Vercel
```

## Run it locally

Create the tables with `schema.sql` in Supabase, copy `server/.env.example` to `server/.env` and fill it in, then:

```bash
npm install
npm start
```
