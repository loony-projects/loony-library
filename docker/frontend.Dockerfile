# Frontend image: production build served by nginx. The API address is
# compiled into the bundle, so it's a build argument (VITE_API_URL), not a
# runtime setting - rebuild the image after changing it.
FROM node:24-alpine AS build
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
RUN npm ci -w frontend --no-audit --no-fund
COPY frontend/ frontend/
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w frontend

FROM nginx:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --retries=5 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
