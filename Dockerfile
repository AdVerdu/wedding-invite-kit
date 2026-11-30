# syntax=docker/dockerfile:1

FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS tooling
RUN apt-get update \
  && apt-get install -y --no-install-recommends git \
  && rm -rf /var/lib/apt/lists/*

FROM tooling AS dev
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173", "--strictPort"]

FROM tooling AS test
COPY . .
CMD ["npm", "test"]

FROM base AS build
COPY . .
ARG BASE_PATH=/
ARG SITE_URL
ENV BASE_PATH=${BASE_PATH}
ENV SITE_URL=${SITE_URL}
RUN npm run build

FROM nginx:alpine AS preview
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
