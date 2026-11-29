FROM node:24-bookworm-slim

WORKDIR /app/backend
ENV NODE_ENV=production

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

COPY backend/server.js ./
COPY backend/api/ ./api/
COPY backend/legacy/ ./legacy/
COPY backend/lib/ ./lib/
COPY frontend/index.html frontend/login.html frontend/counter.html /app/frontend/
COPY frontend/assets/ /app/frontend/assets/

USER node
EXPOSE 5173
CMD ["node", "server.js"]
