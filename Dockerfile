# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

# Development (docker compose): API with watch + Vite dev server
FROM base AS dev
COPY package.json package-lock.json ./
COPY web/package.json web/package-lock.json ./web/
RUN npm ci && npm --prefix web ci
EXPOSE 3000 5173
CMD ["npm", "run", "dev"]

# Build API and front end
FROM base AS build
COPY package.json package-lock.json ./
COPY web/package.json web/package-lock.json ./web/
RUN npm ci && npm --prefix web ci
COPY . .
RUN npm run build && npm run build:web

FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Production (Coolify)
FROM base AS production
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/web/dist ./web/dist
COPY drizzle ./drizzle
COPY package.json ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
