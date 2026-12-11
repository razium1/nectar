FROM node:22-slim

WORKDIR /app

# Copy shared types and server package files
COPY shared ./shared
COPY server/package.json server/package-lock.json* ./server/

RUN npm install --prefix server

# Copy server source and build
COPY server/tsconfig.json ./server/
COPY server/src ./server/src

RUN npm run build --prefix server

ENV NODE_ENV=production
EXPOSE 3001

CMD ["node", "server/dist/server/src/index.js"]
