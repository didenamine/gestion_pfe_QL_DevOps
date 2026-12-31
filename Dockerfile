# Image de production, en deux étapes : les dépendances sont installées dans « build »,
# et seul le résultat est copié dans « runtime ».
FROM node:22.24.0-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS base
ENV NODE_ENV=production
WORKDIR /app

# ---------- Étape 1 : dépendances de production ----------
FROM base AS build
COPY package.json package-lock.json ./
# bcrypt 6 fournit un binaire précompilé pour Alpine (musl, x64 et arm64) : aucun compilateur n'est
# nécessaire. Pour un module natif sans binaire, ajouter ici : RUN apk add --no-cache python3 make g++
RUN npm ci --omit=dev --no-audit --no-fund

# ---------- Étape 2 : exécution ----------
FROM base AS runtime
# L'API se lance avec node : npm est inutile ici, et ses dépendances embarquées (tar, cross-spawn)
# ont des vulnérabilités signalées par Trivy.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/node_modules ./node_modules
COPY package.json server.js ./
COPY src ./src

# L'API enregistre les rapports dans uploads/ ; le reste appartient a root.
RUN mkdir -p uploads/reports && chown -R node:node uploads
USER node

EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=3s --start-period=20s --retries=5 \
  CMD ["node", "-e", "fetch(`http://localhost:${process.env.PORT || 3000}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]

CMD ["node", "server.js"]
