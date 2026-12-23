FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY contracts/ contracts/
COPY src/ src/
RUN ./node_modules/.bin/tsc -p tsconfig.build.json --declaration false

FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8791 INKD_DATA=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && mkdir -p /data && chown node:node /data && chmod 700 /data
COPY --from=build /app/dist/src/ dist/src/
COPY --from=build /app/dist/contracts/ dist/contracts/
COPY migrations/ migrations/
COPY tools/start.mjs tools/credentials.mjs tools/
USER node
EXPOSE 8791
CMD ["node", "tools/start.mjs"]
