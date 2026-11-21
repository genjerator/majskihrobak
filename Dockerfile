# Production image: Meteor builds the app, a slim Node image runs it.
# Node version must match Meteor 3.6.1's bundled Node (`meteor node --version`).

FROM node:22-bookworm AS build
ENV METEOR_ALLOW_SUPERUSER=1 \
    PATH="/root/.meteor:$PATH"
RUN curl -sSL "https://install.meteor.com/?release=3.6.1" | sh

WORKDIR /src
COPY package.json package-lock.json ./
RUN meteor npm ci --no-audit --no-fund
COPY . .
RUN meteor build --directory /build --server-only \
 && cd /build/bundle/programs/server \
 && meteor npm install --omit=dev --no-audit --no-fund

FROM node:26.13.1-bookworm-slim
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /build/bundle ./
USER node
EXPOSE 3000
CMD ["node", "main.js"]
