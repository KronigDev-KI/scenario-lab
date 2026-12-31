FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./

# The interface becomes plain files; none of its build tools end up in the final image.
FROM deps AS web
RUN npm ci
COPY tsconfig.json ./
# The interface shares types and the draft check with the server.
COPY server/src server/src
COPY web web
RUN npx vite build web

FROM deps
ARG VERSION=dev
LABEL org.opencontainers.image.title="Scenario Lab" \
      org.opencontainers.image.description="AI people live on their own in any world you describe." \
      org.opencontainers.image.source=https://github.com/KronigDev-KI/scenario-lab \
      org.opencontainers.image.version=$VERSION \
      org.opencontainers.image.licenses=MIT
# A container has no "this computer only": whoever runs it decides who reaches the port.
ENV NODE_ENV=production HOST=0.0.0.0 PORT=7300 DATA_DIR=/data
RUN npm ci --omit=dev && npm cache clean --force && mkdir /data && chown node:node /data
COPY server server
COPY --from=web /app/web/dist web/dist
USER node
EXPOSE 7300
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:7300/api/session || exit 1
CMD ["node", "server/src/main.ts"]
