FROM node:22.22.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --engine-strict --no-fund --no-audit
COPY tsconfig.json ./
COPY src/core ./src/core
COPY src/api ./src/api
USER node
CMD ["node", "--import", "tsx", "src/api/server.ts"]
