# PromoHook

[English](README.md)

Monolito: API NestJS (`src/`) + front Vue 3 com TypeScript, Tailwind e shadcn-vue (`web/`), PostgreSQL via Drizzle e login com JWT.

## Desenvolvimento

Requer Node 24.15 ou mais novo (veja `.nvmrc`) e Docker. Copie `.env.example` para `.env` e preencha (`JWT_SECRET` com pelo menos 32 caracteres: `openssl rand -base64 48`).

Tudo no Docker:

```bash
docker compose up --build        # Postgres 17 + API (watch) + Vite
docker compose exec app npm run seed
```

Ou só o banco no Docker e o resto local:

```bash
docker compose up -d db
npm install && npm --prefix web install
npm run seed                     # cria ou atualiza o admin do .env
npm run dev                      # API em :3000, front em :5173 (proxy de /api)
```

Abra http://localhost:5173. As migrations rodam sozinhas quando a API sobe. Depois de mudar `src/db/schema.ts`: `npm run db:generate`.

## Contas

Qualquer pessoa cria uma conta em `/cadastro` com um usuário e uma senha de pelo menos 8 caracteres. A conta nova é sempre de usuário comum. `npm run seed` cria ou atualiza o admin a partir de `ADMIN_NAME`, `ADMIN_USERNAME` e `ADMIN_PASSWORD`. Administradores gerenciam os usuários na página **Usuários**. Entrar com o Telegram cria a conta a partir do perfil do Telegram e não pede usuário nem telefone. O telefone fica salvo quando o cliente do Telegram conecta.

## Alertas do Telegram

Na página **Telegram** cada usuário conecta a própria conta (telefone, código e, se tiver, a senha de duas etapas), escolhe os grupos e canais de promoção e monta uma lista de palavras. O match é de palavra inteira, sem diferenciar maiúsculas nem acentos: `ps5` casa com `PS5 Slim` e `#ps5`, não com `ps50`; `cafe` casa com `Café`. Uma frase casa atravessando qualquer espaço em branco.

Quando uma mensagem num desses chats casa, o PromoHook manda na hora um alerta pelo bot de `TELEGRAM_BOT_TOKEN`: as palavras encontradas, o título do chat, o texto da mensagem e um link para a mensagem quando o chat é um supergrupo ou canal. A página pode mandar um alerta de teste. Um bot só fala com quem já o iniciou, então a própria conta do usuário manda o `/start` assim que o monitoramento começa. Os grupos podem continuar silenciados; só a conversa com o bot precisa tocar.

- Requer `TELEGRAM_API_ID` e `TELEGRAM_API_HASH`, de https://my.telegram.org, e `TELEGRAM_BOT_TOKEN`, de um bot criado com o [@BotFather](https://t.me/BotFather). Sem os três, a página do Telegram fica desativada.
- O código fica em `src/telegram/`. A conexão usa o protocolo de cliente do Telegram (MTProto, via [GramJS](https://gram.js.org)), não a API de bots, porque um bot não lê chats dos quais não é membro.
- As sessões ficam criptografadas com uma chave derivada do `JWT_SECRET`. Trocar esse segredo desconecta todas as contas do Telegram.
- Rode **uma instância só**: cada instância abre uma conexão por conta conectada, e duas instâncias mandariam cada alerta em dobro.

## Produção (Coolify)

- Build pack **Dockerfile** (alvo final `production`), porta **3000**. A imagem serve a API em `/api` e o front no mesmo domínio.
- Health checks, públicos e fora de `/api`: `GET /health` diz se o processo responde, sem tocar no banco; `GET /ready` checa o PostgreSQL e responde 503 se ele cair ou durante o desligamento. O `HEALTHCHECK` do Dockerfile usa `/ready`; no Coolify, aponte o health check para `/ready` na porta 3000.
- O banco roda separado. No Coolify, configure `NODE_ENV=production`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL` (o padrão é false), `JWT_SECRET`, `JWT_TTL`, `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` e `TELEGRAM_BOT_TOKEN`. Opcionais: `OBSERVE_APP_KEY` e `OBSERVE_APP_SECRET` enviam traces, erros, logs e métricas para o [NestJS Observe](https://observe.nestjs.com) (`npx @nestjs/observe link`).
- Para criar o admin, defina `ADMIN_NAME`, `ADMIN_USERNAME` e `ADMIN_PASSWORD` e rode no terminal do container: `node dist/seed.js`. A imagem de produção não traz o Nest CLI, então `npm run seed` não funciona lá.
