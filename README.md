# firebase-paypal-fixed

![CI](https://github.com/MedhatSedhom/firebase-paypal-fixed/actions/workflows/ci.yml/badge.svg)

A PayPal Checkout integration on Firebase Hosting + Cloud Functions (Express). It's an upgraded rewrite of my 2022 [firebase-paypal](https://github.com/MedhatSedhom/firebase-paypal) demo.

## What changed from the original

| Area | Original (2022) | Fixed |
|---|---|---|
| Runtime | Node 16 (end of life), firebase-functions v3 | Node 22, firebase-functions v6 (2nd gen), firebase-admin v13 |
| Secrets | `.env` with credentials committed | `.env` git-ignored, `.env.example` provided |
| Order request | `body: {}` sent as a non-JSON body | JSON body with the amount the user picked |
| Amount | hard-coded 100 EUR and a hard-coded address | validated amount (0.01–10000, 2 decimals) and currency allow-list |
| Payment capture | captured in the browser | captured server-side via `POST /api/orders/:id/capture` |
| Errors | swallowed by `console.log`, then a crash on `undefined` | PayPal errors raised with status codes and returned as JSON |
| OAuth | new token on every request | token cached until shortly before it expires |
| Environments | sandbox URL hard-coded | `PAYPAL_ENV=sandbox|live` |
| Dependencies | axios, qs, dotenv | native `fetch`/`URLSearchParams` |
| Quality | no tests | `node:test` + supertest suite, GitHub Actions CI |

## API

| Method | Path | Description |
|---|---|---|
| GET | `/` or `/paypal` | Checkout page |
| GET | `/healthz` | Health check |
| POST | `/api/orders` | `{ "amount": "10.00", "currency": "EUR", "description": "…" }` → `{ id, status }` |
| POST | `/api/orders/:id/capture` | Captures an approved order → `{ id, status, captureId, amount }` |

## Run locally

```sh
cd functions
cp .env.example .env      # add your PayPal sandbox credentials
npm install
npm test
npx firebase-tools emulators:start --only functions,hosting
```

Deploy with `npx firebase-tools deploy` (needs a Firebase project on the Blaze plan).

## Project layout

```
functions/
  app.js          Express app (routes, validation, error handling)
  paypal-api.js   PayPal REST client (OAuth caching, orders, capture)
  index.js        Cloud Function entry point
  views/          Checkout page
  test/           Unit and HTTP tests
public/           Static assets (browser script, 404)
```

## License

MIT, see [LICENSE](LICENSE).
