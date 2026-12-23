# Hilitr web (Next.js). In production Caddy routes /api/* straight to the API; the Next rewrite is only a fallback.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# The postinstall hook runs scripts/vendor-local-ai.mjs, which is not in the image at this point. Install without scripts here;
# the "prebuild" hook runs the same script in the build stage, where scripts/ and public/ exist.
RUN npm ci --ignore-scripts

FROM node:22-alpine AS build
WORKDIR /app
# Build-time settings (NEXT_PUBLIC_* are inlined into the bundle; rewrites/CSP are resolved at build time)
ARG BACKEND_URL=http://api:8000
ARG NEXT_PUBLIC_COMPANY_NAME=
ARG NEXT_PUBLIC_CONTACT_EMAIL=
ARG NEXT_PUBLIC_SITE_URL=
ARG MEDIA_ORIGINS=
ENV BACKEND_URL=$BACKEND_URL NEXT_PUBLIC_COMPANY_NAME=$NEXT_PUBLIC_COMPANY_NAME \
    NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL MEDIA_ORIGINS=$MEDIA_ORIGINS NEXT_TELEMETRY_DISABLED=1
# Caddy routes /api/* straight to the API (http, inside the compose network); the Next rewrite is only a fallback, so the https-only BACKEND_URL check is skipped.
ENV ALLOW_NO_BACKEND=1
# Without the public address the sitemap, robots.txt and share links have nothing correct to point at: stop the build instead.
RUN test -n "$NEXT_PUBLIC_COMPANY_NAME" -a -n "$NEXT_PUBLIC_CONTACT_EMAIL" || { echo "Build arguments NEXT_PUBLIC_COMPANY_NAME and NEXT_PUBLIC_CONTACT_EMAIL are required: the privacy policy and terms name the operator and a contact address" >&2; exit 1; }
RUN test -n "$NEXT_PUBLIC_SITE_URL" || { echo "Build argument NEXT_PUBLIC_SITE_URL is required (for example https://hilitr.example)" >&2; exit 1; }
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 ALLOW_NO_BACKEND=1
RUN addgroup -S app && adduser -S app -G app
# --chown on COPY avoids the second copy of node_modules that a recursive chown would add to the image
COPY --from=build --chown=app:app /app/package.json /app/package-lock.json ./
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/.next ./.next
COPY --from=build --chown=app:app /app/public ./public
COPY --from=build --chown=app:app /app/next.config.ts ./next.config.ts
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/login >/dev/null 2>&1 || exit 1
CMD ["npm", "run", "start"]
