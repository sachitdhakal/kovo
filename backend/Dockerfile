FROM node:24-alpine AS storefront
WORKDIR /store
COPY package*.json ./
RUN npm ci
COPY index.html tsconfig.json vite.config.ts ./
COPY src/ src/
COPY public/ public/
RUN VITE_KOVO_API=/api/kovo npm run build

FROM caddy:2-alpine
COPY --from=storefront /store/dist /srv
COPY backend/Caddyfile /etc/caddy/Caddyfile
