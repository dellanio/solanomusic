FROM node:24.24.0-bookworm-slim AS deps
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --engine-strict --no-fund --no-audit

FROM python:3.12-slim-bookworm AS metrics
WORKDIR /build
COPY tools/qa/requirements-pdf.txt ./tools/qa/
RUN python -m pip install --no-cache-dir --only-binary=:all: --no-deps -r tools/qa/requirements-pdf.txt
COPY tools/qa/pdf_readers.py tools/qa/pdf-readers.json ./tools/qa/
RUN python tools/qa/pdf_readers.py
COPY tools/qa/pdf_table.py tools/qa/pdf-reference.json ./tools/qa/
COPY tools/documentacao/fontes ./tools/documentacao/fontes
COPY --from=deps /build/node_modules/vexflow/build/esm/src/fonts/bravura.js ./node_modules/vexflow/build/esm/src/fonts/
RUN python tools/qa/pdf_table.py

FROM deps AS press
COPY --from=metrics /build/build/fontes/tabela-pdf.json ./build/fontes/
COPY tsconfig.json vite.press.ts LICENSE ./
COPY tools/qa/licenses.ts tools/qa/pdf-fonts.ts ./tools/qa/
COPY tools/qa/licenses ./tools/qa/licenses
COPY src ./src
COPY tools/documentacao/fontes ./tools/documentacao/fontes
RUN SM61_TABELA_PDF=build/fontes/tabela-pdf.json npm run build:press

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
