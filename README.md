# Shopping Cart & Checkout (TypeScript)

[![tests](https://github.com/nauman-ahmed/shopping-cart-ts/actions/workflows/tests.yml/badge.svg)](https://github.com/nauman-ahmed/shopping-cart-ts/actions/workflows/tests.yml)

A full-stack shop: a **React + TypeScript** frontend on top of a **NestJS + PostgreSQL** REST API, structured with **strict Domain-Driven Design**.

It's a port of my [PHP/Symfony version](https://github.com/nauman-ahmed/shopping-cart-php). The domain model, the use cases and the HTTP API are the same; only the language and framework changed. Because the domain and application layers don't depend on any framework, they moved over almost one-to-one.

## Demo

[![Demo: browsing, cart, checkout, payment, a failed payment, login rate limiting and the API docs](docs/demo.gif)](docs/demo.mp4)

A 100-second walkthrough with captions: logging in, cart and checkout, paying, a failed payment that releases its stock, staying logged in after a reload, login rate limiting and the OpenAPI docs. [Watch the MP4](docs/demo.mp4) for full quality.

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query for server state, plain CSS with light and dark mode
- **API:** NestJS 11, TypeScript (strict mode), Zod for request validation, OpenAPI docs with Swagger UI
- **Database:** PostgreSQL with plain SQL through `pg`. There's no ORM, so the mapping between aggregates and tables is explicit.
- **Tests:** 125 API tests with Jest and Supertest (unit, architecture, end-to-end against a real database) and frontend tests with Vitest and Testing Library
- **CI:** GitHub Actions with a PostgreSQL service container, plus a job that builds the Docker image and checks it starts
- **Deployment:** one Docker image that serves the API and the React app; a Render Blueprint for a live demo

## Run it

### With Docker (quickest)

```bash
docker compose up --build                  # shop on http://localhost:8080, API docs on /docs
```

This starts PostgreSQL and the app. On first start the app creates the tables and the demo data; after that, restarts keep your carts and orders (`docker compose down -v` starts over, which is also needed after pulling a version with new tables). If a port is taken: `APP_PORT=8090 DB_PORT=55432 docker compose up --build`.

### For development

You need Node 20+ and PostgreSQL. Use a local install, or `docker compose up -d db`.

```bash
npm install
cp apps/api/.env.example apps/api/.env     # adjust DATABASE_URL if needed
cd apps/api
npm run db:reset                           # tables + demo data
npm run dev                                # API on http://localhost:3000
npm test                                   # needs the shopping_cart_test database
```

In a second terminal, start the frontend:

```bash
cd apps/web
npm run dev                                # http://localhost:5173 (calls the API through Vite's /api proxy)
npm test
```

If port 3000 is taken, start the API with `PORT=3001 npm run dev` and the frontend with `API_URL=http://localhost:3001 npm run dev`.

**Demo data:**
- Users: `anna@example.com` / `anna-demo-password` and `ben@example.com` / `ben-demo-password` (the login page also has one-click demo buttons)
- Products: 101 Wireless Mouse €25 (50 in stock), 102 Laptop €999 (1 in stock), 103 USB-C Cable €9 (0 in stock)

Log in to get an access token, then send it as `Authorization: Bearer <token>`:

```bash
TOKEN=$(curl -s -X POST localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"anna@example.com","password":"anna-demo-password"}' | node -pe 'JSON.parse(fs.readFileSync(0)).accessToken')
```

### Authentication

- **Login:** `POST /auth/login` checks the password against a **scrypt** hash (salted, from Node's standard library) and returns a short-lived **JWT access token** (15 minutes) plus a **refresh token** in a cookie.
- **Tokens:** signed with HS256 and a secret from `JWT_SECRET`. When verifying, the algorithm and issuer are fixed, so `alg: none`, tampered, expired or foreign tokens are all rejected with 401.
- **No user enumeration:** a wrong password and an unknown email get the same answer. An unknown email still runs a password check, so the response takes the same time.
- **Identity module:** authentication is its own module (`identity/`) with the same layers as the others. Controllers only see a `CustomerId`, so the earlier `X-User-Id` demo header was replaced without touching any use case.
- **Refresh tokens:** a random 256-bit token in an **httpOnly, SameSite=Strict** cookie (Secure in production), valid for 7 days. JavaScript can't read it, so an XSS bug can't steal it, and other sites can't make the browser send it. `POST /auth/refresh` exchanges it for a new access token.
  - **Rotation:** every refresh replaces the token with a new one. The database stores only a SHA-256 hash, so a database leak doesn't leak usable tokens.
  - **Reuse detection:** if an already rotated token comes back, someone has a copy of it, so the whole token family (that login) is revoked and both the thief and the user have to log in again.
  - **No double spending:** the token row is locked (`SELECT … FOR UPDATE`), so of two parallel refreshes with the same token exactly one wins; an e2e test checks this.
  - **Logout:** `POST /auth/logout` revokes the session and clears the cookie; other devices stay logged in.
- **Rate limiting:** failed logins are limited to **5 per email and IP address** and **20 per IP address** in a sliding 15-minute window. Above that, `POST /auth/login` answers `429 TOO_MANY_LOGIN_ATTEMPTS` with a `Retry-After` header.
  - **No lockout attacks:** the account limit is per email *and* IP, so nobody can lock a real user out of their account from elsewhere. The per-IP limit catches one address trying many emails.
  - **No user enumeration:** the limit is checked before the password and works the same for unknown emails.
  - **Race-free:** each attempt is recorded before the password check, under a per-IP PostgreSQL advisory lock, and removed if the password is right. Of 12 parallel wrong guesses exactly 5 are checked; an e2e test proves this and fails when the lock is removed.
  - **Shared by all instances:** failures live in PostgreSQL (email, IP address and time only, never the password), not in one process's memory.
  - **Behind a proxy:** set `TRUST_PROXY` to the number of proxy hops so the real visitor IP is used. Without it, `X-Forwarded-For` is ignored, because clients can fake it.
- **Frontend storage:** the access token is kept **in memory only**, never in `localStorage` or `sessionStorage`. After a reload the app calls `/auth/refresh` to restore the session. When the API rejects an expired access token, the client refreshes once and repeats the request, so users don't notice the 15-minute lifetime. Parallel requests share one refresh call, because sending the same refresh token twice would look like theft.

### Frontend

- **Products:** stock badges, a quantity picker, and sold-out items disabled
- **Cart:** change quantities, remove items, empty the cart, and see live totals with shipping
- **Checkout:** creates the order and opens it. Errors from the API, such as "Not enough stock", are shown inline.
- **Orders:** history with status badges, plus an order page where you can pay or simulate a failed payment

All server data goes through one typed API client (`apps/web/src/api/client.ts`) and TanStack Query hooks. After each change, the hooks invalidate exactly the data that changed: cart, stock or orders.

```bash
curl -X POST localhost:3000/cart/items -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"productId":101,"quantity":2}'
curl -X POST localhost:3000/checkout -H "Authorization: Bearer $TOKEN"
curl -X POST localhost:3000/orders/1/payments -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -d '{"succeed":true}'
```

## Deployment

The `Dockerfile` builds one small image (Node 22 Alpine, production dependencies only, runs as a non-root user):

- The **API also serves the built React app**. The frontend calls `/api/...`, exactly as behind the Vite dev proxy, so the same build works locally and in production. A browser reload on a page such as `/cart` gets `index.html`, and React Router takes over.
- `GET /health` checks the database connection; Docker's `HEALTHCHECK` and the hosting platform use it.
- Settings come from environment variables:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Signing key for login tokens, at least 32 characters (required in production) |
| `TRUST_PROXY` | Number of proxies in front of the app (e.g. `1` behind a load balancer), so rate limiting sees the visitor's IP; unset means none |
| `COOKIE_SECURE` | Send the refresh cookie over HTTPS only; defaults to `true` when `NODE_ENV=production` |
| `PORT` | Port to listen on (default 3000) |
| `DB_SETUP` | `if-empty` creates the tables and demo data on a new database (the image's default); `reset` starts from the demo data on every start |
| `WEB_DIST` | Folder with the React build to serve (set in the image) |

**Live demo on Render:** `render.yaml` describes the web service and a PostgreSQL database. In the Render dashboard choose *New → Blueprint* and pick this repository; Render generates `JWT_SECRET`, connects the database and deploys every push to `main`. On the free plan the service sleeps after 15 idle minutes, so the first request after that takes up to a minute. Render's free database expires after 30 days; for a demo that stays up longer, delete the `databases` entry and set `DATABASE_URL` to any hosted PostgreSQL (e.g. a free Neon database, with `?sslmode=require`).

## Endpoints

**Interactive docs:** with the API running, open **http://localhost:3000/docs** (Swagger UI) or get the raw spec at `/docs/openapi.json`. Log in with `POST /auth/login`, click **Authorize**, paste the token, and try every endpoint from the browser.

The docs are generated from the same **Zod schemas** that validate the requests. The response schemas are strict, and `test/e2e/contract.test.ts` checks the real responses against them, so a field that is added or renamed without updating the docs fails the build.


| Method | Path | Status |
|---|---|---|
| POST | `/auth/login` `{"email":"...","password":"..."}` | 200 token / 401 / 400 / 429 (no login needed) |
| POST | `/auth/refresh` (refresh cookie) | 200 new token + new cookie / 401 |
| POST | `/auth/logout` (refresh cookie) | 204 |
| GET | `/auth/me` | 200 |
| GET | `/products` | 200 (no login needed) |
| GET | `/cart` | 200 |
| POST | `/cart/items` `{"productId":101,"quantity":2}` | 201 new / 200 already in cart |
| PATCH | `/cart/items/:id` `{"quantity":3}` | 200 / 404 |
| DELETE | `/cart/items/:id` | 204 |
| DELETE | `/cart/items` | 204 |
| POST | `/checkout` | 201 / 400 empty / 409 out of stock |
| GET | `/orders` | 200 |
| GET | `/orders/:id` | 200 / 403 / 404 |
| POST | `/orders/:id/payments` `{"succeed":true}` | 201 / 404 / 409 (fake payment provider) |

Every error has the same JSON shape: `{"error": "INSUFFICIENT_STOCK", "message": "...", ...details}`.

## Architecture

Five modules (bounded contexts). Each one has the same four layers:

```
apps/api/src/<module>/
  domain/          aggregates, value objects, repository interfaces, domain events, errors
                   -> plain TypeScript: no NestJS, no pg, no other modules
  application/     use cases, ports (interfaces the use case needs), event handlers
  infrastructure/  PostgreSQL repositories, SQL read models, adapters that implement the ports
  ui/              NestJS controllers: HTTP -> use case -> JSON

Modules: catalog  cart  inventory  ordering  payment   (+ identity for the login check)
shared/  domain: Money (integer cents), Quantity, Totals, typed ids, AggregateRoot
         infrastructure: Database (transactions via AsyncLocalStorage), outbox event bus, optimistic locking
```

**Dependency rule:** `ui → application → domain ← infrastructure`. The test in `test/unit/architecture.test.ts` checks it on every run.

**No framework in the core:** domain and application classes have no decorators. The `*.module.ts` files are the composition root, where Nest builds each class with `useFactory` and plugs the adapters into the ports.

### How the modules work together

```
POST /checkout                                    (one database transaction)
  ordering  CheckoutService
     ├─ CheckoutSource port ──► CartCheckoutSource ──► cart's read model (current prices)
     ├─ Order.place()  records  OrderPlaced
     └─ EventBus.publish(OrderPlaced)
            ├─ outbox_events  ← stored as JSON in the same transaction
            ├─ inventory  StockReservationHandler.onOrderPlaced  → Stock.reserve()   (throws → rollback)
            └─ cart       CheckOutCartWhenOrderPlaced           → Cart.checkOut()

POST /orders/:id/payments
  payment   PaymentService
     ├─ Orders port ──► OrderingAdapter ──► ordering's OrderQueries / OrderPaymentService
     └─ ordering confirms or cancels the Order → OrderConfirmed / OrderCancelled
            └─ inventory  confirmSale() / release()
```

### Design decisions

- **Money as integer cents**, never floating point.
- **Prices come from the catalog, never from the client.** Order lines keep a snapshot of the name and price at purchase time.
- **The order state machine** goes `PENDING_PAYMENT → CONFIRMED | CANCELLED`. Any other transition returns 409.
- **No overselling, even under concurrency:**
  - optimistic locking with a version column on stock and orders
  - `SELECT … FOR UPDATE` on the active cart
  - a `CHECK (available >= 0)` constraint as the last line of defence
  - an end-to-end test fires two parallel checkouts for the last laptop, and exactly one wins
- **Transactional outbox:** domain events are stored in the same transaction as the change, ready for a worker to forward them to a message broker.
- **Not found and not yours look the same** for payments, so other customers' order ids aren't revealed.

## Roadmap

- [x] JWT authentication
- [x] Refresh tokens in an httpOnly cookie, with rotation and reuse detection
- [x] Rate limiting on login
- [x] React + TypeScript frontend (products, cart, checkout, order history)
- [x] OpenAPI / Swagger documentation, checked by contract tests
- [ ] Outbox worker that publishes events asynchronously
- [x] Docker image and a Render Blueprint for a live demo
