FROM node:22-alpine AS build
WORKDIR /workspace
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install
COPY apps/api apps/api
ENV DATABASE_URL=postgresql://build:build@localhost:5432/fleet?schema=public
RUN npm run db:generate -w @fleet/api && npm run build -w @fleet/api

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /workspace
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install --omit=dev
COPY --from=build /workspace/apps/api/dist apps/api/dist
COPY --from=build /workspace/apps/api/prisma apps/api/prisma
COPY --from=build /workspace/node_modules/.prisma node_modules/.prisma
COPY --from=build /workspace/node_modules/@prisma node_modules/@prisma
WORKDIR /workspace/apps/api
EXPOSE 4000
CMD ["node", "dist/src/server.js"]
