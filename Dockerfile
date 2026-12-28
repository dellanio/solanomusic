FROM node:24.24.0-bookworm-slim AS press
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --engine-strict --no-fund --no-audit
COPY tsconfig.json vite.press.ts LICENSE ./
COPY tools/qa/licenses.ts tools/qa/pdf-fonts.ts ./tools/qa/
COPY tools/qa/licenses ./tools/qa/licenses
COPY src ./src
COPY tools/documentacao/fontes ./tools/documentacao/fontes
RUN npm run build:press

FROM node:24.24.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production CHROME_PATH=/usr/bin/chromium
RUN apt-get update && apt-get install -y --no-install-recommends chromium chromium-sandbox \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --engine-strict --no-fund --no-audit \
    && test -z "$(find node_modules -type d -path '*/@pdf-lib/fontkit')"
COPY tsconfig.json LICENSE ./
COPY src/core ./src/core
COPY src/api ./src/api
COPY src/layout ./src/layout
COPY src/workers ./src/workers
COPY --from=press /build/build/press ./build/press
COPY tools/documentacao/fontes/inter/OFL.txt ./licenses/inter.txt
COPY tools/documentacao/fontes/lora/OFL.txt ./licenses/lora.txt
USER node
CMD ["node", "--import", "tsx", "src/api/server.ts"]
