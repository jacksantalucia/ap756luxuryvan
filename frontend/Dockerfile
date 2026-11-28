FROM node:20-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL=http://localhost:8000/api
# Proxy target for the back-office API, baked into the build's rewrites.
ARG API_URL_INTERNAL=http://api:8000/api
# Secret back-office path and admin API prefix (see middleware.ts).
ARG NEXT_PUBLIC_ADMIN_PATH=admin
ARG ADMIN_API_PREFIX=admin
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL API_URL_INTERNAL=$API_URL_INTERNAL NEXT_PUBLIC_ADMIN_PATH=$NEXT_PUBLIC_ADMIN_PATH ADMIN_API_PREFIX=$ADMIN_API_PREFIX
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# Server components fetch the fleet from the API container
ENV API_URL_INTERNAL=http://api:8000/api
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
