# ClassLens runs as one container that serves the API and the built React site.
# Pick a Node that has the built-in SQLite module (added in 22.5, stable in 22.13+).
#
# Build in a bigger image, then copy only what the server needs into a small runtime image,
# so the final image doesn't carry the TypeScript or Vite build tools.

# ---------- build ----------
FROM node:22.13-slim AS build
WORKDIR /app

# Copy manifests first, so Docker caches the install step when source changes but deps don't.
COPY package.json package-lock.json ./
COPY server/package.json server/package-lock.json server/
COPY client/package.json client/package-lock.json client/

# --include=dev so Vite (a devDependency) is available for the build.
RUN npm install --include=dev

# Now the source, then the build.
COPY . .
RUN npm run build

# ---------- runtime ----------
FROM node:22.13-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
# Northflank, Railway and most hosts set this; default to 8080 locally.
ENV PORT=8080

# Only the server's code, the server's production deps, and the client's built site.
COPY --from=build /app/package.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
RUN npm install --omit=dev --prefix server && npm cache clean --force

# SQLite file lives here; attach a volume at /data so it survives redeploys.
RUN mkdir -p /data
ENV DATA_DIR=/data
# Visitors reach the app through the host's proxy, so rate limits use the real address.
ENV TRUST_PROXY=1

EXPOSE 8080
CMD ["npm", "start"]
