# Build stage on the machine's own platform: the output is plain JavaScript, so an
# amd64 image built on an arm64 laptop only emulates the small runtime stage
FROM --platform=$BUILDPLATFORM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# Stamped into the footer by vite.config.ts; ops/release.sh passes them
ARG APP_VERSION=dev
ARG APP_REVISION=
RUN npm run build && npm prune --omit=dev

# Typst sets the PDFs: the official static musl build, pinned and checked by its hash
FROM alpine:3.25@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS typst
ARG TARGETARCH
ARG TYPST_VERSION=0.15.1
RUN case "$TARGETARCH" in \
      amd64) arch=x86_64; sha=a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c ;; \
      arm64) arch=aarch64; sha=5aa8d74a3d906e60ea12a66ac2f37f8eef1b14cbad7182a745e393a10c23dcee ;; \
      *) echo "no typst build for $TARGETARCH" >&2; exit 1 ;; \
    esac \
 && wget -qO typst.tar.xz "https://github.com/typst/typst/releases/download/v$TYPST_VERSION/typst-$arch-unknown-linux-musl.tar.xz" \
 && echo "$sha  typst.tar.xz" | sha256sum -c - \
 && tar -xJf typst.tar.xz --strip-components=1 -C /usr/local/bin "typst-$arch-unknown-linux-musl/typst"

FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
# The node image lags behind Alpine's security fixes (openssl, busybox), so take them at
# build time. APK_REFRESH changes daily (set by infra/bin/release) so this layer is never
# served stale from cache
ARG APK_REFRESH
RUN apk upgrade --no-cache
WORKDIR /app
ENV NODE_ENV=production \
    DATA_DIR=/data \
    TYPST_ROOT=/app/typst \
    TYPST_BIN=/usr/local/bin/typst \
    PORT=3000 \
    # Keeps the heap well inside the container's memory limit
    NODE_OPTIONS="--max-old-space-size=128 --disable-warning=ExperimentalWarning"
COPY --from=typst /usr/local/bin/typst /usr/local/bin/typst
COPY --from=build /app/build build
COPY --from=build /app/node_modules node_modules
COPY package.json .
COPY invoice typst/invoice
COPY fonts typst/fonts
# The app never calls npm at runtime, and the copy bundled with the base image
# carries its own CVEs (brace-expansion, undici, http-cache-semantics)
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
 && mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 3000
# Every probe starts a process in the container: at 30 s they were nearly all the CPU time the idle app used.
# While it starts, every 2 s, so a deploy sees it ready at once
HEALTHCHECK --interval=2m --timeout=5s --start-period=60s --start-interval=2s \
  CMD wget -qO /dev/null http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "build"]
