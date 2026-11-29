# PromoHook

Monolito: API NestJS (`src/`) + front Vue 3 com TypeScript, Tailwind e shadcn-vue (`web/`), PostgreSQL via Drizzle e login com JWT.

## Desenvolvimento

Requer Node 22.18+ (veja `.nvmrc`) e Docker. Copie `.env.example` para `.env` e preencha (`JWT_SECRET` com pelo menos 32 caracteres: `openssl rand -base64 48`).

Tudo no Docker:

```bash
docker compose up --build        # Postgres + API (watch) + Vite
docker compose exec app npm run seed
```

Ou só o banco no Docker e o resto local:

```bash
docker compose up -d db
npm install && npm --prefix web install
npm run seed                     # cria/atualiza o admin do .env
npm run dev                      # API em :3000, front em :5173
```

Abra http://localhost:5173. As migrations rodam sozinhas quando a API sobe. Depois de mudar `src/db/schema.ts`: `npm run db:generate`.

## Produção (Coolify)

- Build pack **Dockerfile** (alvo final `production`), porta **3000**. A imagem serve a API em `/api` e o front no mesmo domínio.
- O banco roda separado: configure no Coolify as variáveis `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `JWT_SECRET`, `JWT_TTL`.
- Para criar o admin, defina `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` e rode no terminal do container: `node dist/seed.js`.
