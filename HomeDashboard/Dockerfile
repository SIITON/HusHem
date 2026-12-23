FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY shared/ ../shared/
COPY web/ ./
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache tzdata
ENV NODE_ENV=production PORT=8080 DATA_DIR=/data TZ=Europe/Stockholm
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY shared/ ../shared/
COPY server/src ./src
COPY --from=web /app/web/dist ../web/dist
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node","--disable-warning=ExperimentalWarning","src/index.js"]
