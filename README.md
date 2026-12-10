# PromoHook

[Português](README_pt.md)

Monolith: NestJS API (`src/`) + Vue 3 front end with TypeScript, Tailwind, and shadcn-vue (`web/`), PostgreSQL through Drizzle, and JWT sign-in.

## Development

Requires Node 24.15 or newer (see `.nvmrc`) and Docker. Copy `.env.example` to `.env` and fill it in (`JWT_SECRET` with at least 32 characters: `openssl rand -base64 48`).

Everything in Docker:

```bash
docker compose up --build        # Postgres 17 + API (watch) + Vite
docker compose exec app npm run seed
```

Or just the database in Docker and the rest locally:

```bash
docker compose up -d db
npm install && npm --prefix web install
npm run seed                     # creates or updates the admin from .env
npm run dev                      # API on :3000, front end on :5173 (proxies /api)
```

Open http://localhost:5173. Migrations run on their own when the API starts. After changing `src/db/schema.ts`: `npm run db:generate`.

## Accounts

Anyone can create an account at `/cadastro` with a username and a password of at least 8 characters. A new account is always a regular user. `npm run seed` creates or updates the admin from `ADMIN_NAME`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`. Admins manage users on the **Users** page. Signing in with Telegram creates the account from the Telegram profile and does not ask for a username or a phone number. The phone is stored when the Telegram client connects.

## Telegram alerts

On the **Telegram** page each user connects their own account (phone number, code, and the two-step password if they have one), picks promotion groups and channels, and builds a word list. A match is a whole word, ignoring case and accents: `ps5` matches `PS5 Slim` and `#ps5`, not `ps50`; `cafe` matches `Café`. A phrase matches across any whitespace.

When a message in one of those chats matches, PromoHook sends an alert at once through the bot from `TELEGRAM_BOT_TOKEN`: the matched words, the chat title, the message text, and a link to the message when the chat is a supergroup or channel. The page can send a test alert. A bot only talks to people who have already started it, so the user's own account sends `/start` as soon as monitoring begins. Groups can stay muted; only the conversation with the bot needs to notify.

- Requires `TELEGRAM_API_ID` and `TELEGRAM_API_HASH`, from https://my.telegram.org, and `TELEGRAM_BOT_TOKEN`, from a bot created with [@BotFather](https://t.me/BotFather). Without all three, the Telegram page stays disabled.
- The code lives in `src/telegram/`. The connection uses the Telegram client protocol (MTProto, via [GramJS](https://gram.js.org)), not the Bot API, because a bot cannot read chats it is not a member of.
- Sessions are stored encrypted with a key derived from `JWT_SECRET`. Changing that secret disconnects every Telegram account.
- Run **a single instance**: each instance opens one connection per connected account, and two instances would send every alert twice.

## Production (Coolify)

- Build pack **Dockerfile** (final target `production`), port **3000**. The image serves the API under `/api` and the front end on the same domain.
- Health checks are public and sit outside `/api`: `GET /health` reports whether the process is responding, without touching the database; `GET /ready` checks PostgreSQL and returns 503 if it is down or during shutdown. The Dockerfile `HEALTHCHECK` uses `/ready`; in Coolify, point the health check at `/ready` on port 3000.
- The database runs separately. In Coolify, set `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` (defaults to false), `JWT_SECRET`, `JWT_TTL`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`, and `TELEGRAM_BOT_TOKEN`. Optional: `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` report traces, errors, logs, and metrics to [NestJS Observe](https://observe.nestjs.com) (`npx @nestjs/observe link`).
- To create the admin, set `ADMIN_NAME`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD`, then run this in the container terminal: `node dist/seed.js`. The production image does not include the Nest CLI, so `npm run seed` does not work there.
