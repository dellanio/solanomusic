# Preparação separada do compilador. O contexto contém somente package.json e o lock fixado.
FROM node:24.24.0-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
RUN mkdir -p /opt/origem && chown node:node /opt/origem
USER node
WORKDIR /opt/origem
COPY --chown=node:node package.json versoes ./
RUN set -eu; \
    mkdir /tmp/gestor; \
    case "$(node -p 'require("./package.json").name')" in \
      '@breezystack/lamejs') \
        cp versoes pnpm-lock.yaml; \
        npm install --prefix /tmp/gestor --ignore-scripts --no-fund --no-audit --no-save pnpm@8.15.9; \
        /tmp/gestor/node_modules/.bin/pnpm install --frozen-lockfile --ignore-scripts; \
        cmp versoes pnpm-lock.yaml ;; \
      '@pdf-lib/fontkit'|'@pdf-lib/unicode-properties') \
        cp versoes yarn.lock; \
        npm install --prefix /tmp/gestor --ignore-scripts --no-fund --no-audit --no-save yarn@1.22.22; \
        /tmp/gestor/node_modules/.bin/yarn install --frozen-lockfile --ignore-scripts --non-interactive --no-progress; \
        cmp versoes yarn.lock ;; \
      *) exit 1 ;; \
    esac
