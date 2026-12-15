# Backend API image. Built from the repo root because the backend uses code
# outside backend/: book-import's markdown parser (a workspace package) and
# frontend/src/markdown.js. The same image runs the book loader (the
# compose "import" service), since book-import is installed here anyway.
FROM node:24-alpine

ENV NODE_ENV=production
WORKDIR /app

# Root lockfile + every workspace's package.json: npm ci checks the lockfile
# against all of them, even when installing only some workspaces.
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
COPY e2e/package.json e2e/
COPY tools/book-import/package.json tools/book-import/
COPY tools/book-import/packages/markdown-parser/package.json tools/book-import/packages/markdown-parser/
COPY tools/book-import/packages/migration/package.json tools/book-import/packages/migration/
COPY tools/book-import/packages/organizer/package.json tools/book-import/packages/organizer/
COPY tools/md-code-unmangler/package.json tools/md-code-unmangler/
# Only the backend's and the loader's dependencies, into the one root
# node_modules (the parser comes along as the loader's dependency). Manifests
# first so this layer is cached until they change. npm doesn't run the
# tree-sitter grammars' install scripts; only their .wasm files are used.
RUN npm ci --omit=dev -w backend -w @loony-library/migration --no-audit --no-fund

COPY tools/book-import/packages tools/book-import/packages
COPY frontend/src/markdown.js frontend/src/markdown.js
COPY backend/src backend/src
COPY backend/scripts backend/scripts
COPY backend/migrations backend/migrations

# Book images and covers (a volume in docker-compose.yml).
RUN mkdir -p backend/data/images backend/data/covers && chown -R node:node backend/data
USER node

WORKDIR /app/backend
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Apply pending migrations (backend/migrations), then serve.
CMD ["sh", "-c", "node scripts/migrate.js && exec node src/server.js"]
