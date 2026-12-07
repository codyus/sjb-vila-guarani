FROM node:22-slim AS base
WORKDIR /app

# Copy only what the API needs: its own package + the shared data directory.
COPY apps/api/package.json apps/api/package-lock.json* ./apps/api/
RUN cd apps/api && npm install --omit=dev=false

COPY apps/api ./apps/api
COPY data/extracted.json ./data/extracted.json
COPY data/blog_posts.json ./data/blog_posts.json
COPY data/media ./data/media

WORKDIR /app/apps/api
RUN npm run build

ENV API_PORT=8080
ENV PORT=8080
EXPOSE 8080

CMD ["node", "dist/index.js"]
