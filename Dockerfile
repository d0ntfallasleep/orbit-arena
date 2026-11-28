FROM node:24-alpine3.23 AS build
WORKDIR /app
COPY . .
RUN npm ci && npm run typecheck && npm run build && npm prune --omit=dev

FROM alpine:3.23
RUN apk add --no-cache libstdc++ && adduser -D arena && mkdir -p /app/logs && chown arena /app/logs
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/shared ./shared
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/package.json ./
ARG GIT_SHA=local
ENV NODE_ENV=production PORT=3000 GIT_SHA=$GIT_SHA
USER arena
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server/main.ts"]
