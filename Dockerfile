# Multi-stage: build the React app, then serve it with nginx.
# Self-hosters never need Node locally — `docker compose up` builds everything.
#
# --platform=$BUILDPLATFORM pins the build stage to the host's native arch even when
# cross-building for other targets (e.g. amd64 host building an arm64 image). The build
# output (static JS/CSS/HTML) is arch-independent, so there's no reason to run it under
# QEMU — and QEMU-emulated npm installs are known to corrupt esbuild/rollup's platform-
# specific native binaries, which is what breaks `vite build` with unrelated-looking
# module-resolution errors.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci 2>/dev/null || npm install
COPY frontend/ ./
RUN npm run build

FROM nginx:alpine
# PORT: what nginx listens on inside the container. Only matters when this image is deployed
# standalone (e.g. a PaaS building just this Dockerfile, no docker-compose) — set it there to
# dodge a host port conflict; the PaaS's own routing/domain config points at the same value.
# Under docker-compose the container always gets 80 (this default) and WEB_PORT in
# docker-compose.yml controls the host-side mapping instead — unrelated knob, don't confuse them.
ENV PORT=80
# API_UPSTREAM: where nginx proxies /api/ to. Default matches the docker-compose service name
# ("api", on the compose network). On a standalone deploy (two separate Dokploy Applications,
# no shared compose network) set this to that api app's internal host — shown in Dokploy as its
# "Internal Host" — e.g. API_UPSTREAM=http://<internal-host>:3000.
ENV API_UPSTREAM=http://api:3000
COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
# exercise media (img/gif) is mounted at runtime from the media volume
