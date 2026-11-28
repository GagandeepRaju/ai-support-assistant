# Production image: a standalone Next.js server (no dev dependencies).

# --- Stage 1: build -----------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app
# Path prefix the app is served under, for example /support. Fixed at build time.
ARG BASE_PATH=""
ENV BASE_PATH=$BASE_PATH NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- Stage 2: run -------------------------------------------------------------
FROM node:22-alpine
WORKDIR /app
ARG BASE_PATH=""
ENV NODE_ENV=production \
    BASE_PATH=$BASE_PATH \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
