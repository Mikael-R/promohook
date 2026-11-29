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

## Alertas do Telegram

Na página **Telegram** cada usuário conecta a própria conta (telefone, código e, se tiver, a senha de duas etapas), escolhe os grupos e canais de promoção e monta uma lista de palavras. Quando chega uma mensagem num desses grupos com alguma das palavras, o PromoHook manda um resumo com o link da mensagem para as **Mensagens Salvas** do próprio usuário. A mensagem vai agendada para uns 10 segundos depois, porque lembretes tocam no celular e mensagens comuns para si mesmo não tocam. Assim os grupos podem continuar silenciados.

- Requer `TELEGRAM_API_ID` e `TELEGRAM_API_HASH`, de https://my.telegram.org.
- O código fica em `src/telegram/`. A conexão usa o protocolo de cliente do Telegram (MTProto, via [GramJS](https://gram.js.org)), não a API de bots, porque um bot não lê grupos dos quais não é membro.
- Rode **uma instância só**: cada instância abre uma conexão por conta conectada, e duas instâncias mandariam cada alerta em dobro.

## Produção (Coolify)

- Build pack **Dockerfile** (alvo final `production`), porta **3000**. A imagem serve a API em `/api` e o front no mesmo domínio.
- O banco roda separado: configure no Coolify as variáveis `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `JWT_SECRET`, `JWT_TTL`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH`.
- Para criar o admin, defina `ADMIN_NAME`, `ADMIN_EMAIL` e `ADMIN_PASSWORD` e rode no terminal do container: `node dist/seed.js`.
