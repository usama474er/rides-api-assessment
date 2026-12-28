# syntax=docker/dockerfile:1
# Node 26 is an LTS line. To make builds repeatable, append @sha256:<digest>:
#   docker buildx imagetools inspect node:26-bookworm-slim
ARG NODE_IMAGE=node:26-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /app

# Dependencies first, so source changes do not invalidate this layer.
# The npm token is mounted for this one command and is never written to a layer.
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=npmrc,target=/run/secrets/npmrc,required=true \
    npm ci --userconfig=/run/secrets/npmrc

COPY . .
RUN npm run build && npm prune --omit=dev

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Files stay owned by root, so the app user can read them but not change them.
COPY --from=build /app ./
# Numeric UID of the "node" user, so Kubernetes can verify it is not root.
USER 1000:1000
EXPOSE 3000
# Exec form: node is PID 1 and receives SIGTERM directly.
# It must run with the handler in lifecycle.js (see INTEGRATION.md).
CMD ["node", "server.js"]
