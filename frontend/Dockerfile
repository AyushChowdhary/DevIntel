FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit
COPY index.html vite.config.js workspace.test.js studio.test.js ./
COPY src ./src
COPY public ./public
RUN node --test workspace.test.js studio.test.js && npm run build

FROM nginxinc/nginx-unprivileged:alpine
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
