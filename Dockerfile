FROM oven/bun:1.5.0-alpine AS build
WORKDIR /site
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY scripts/ scripts/
COPY index.html ./
COPY assets/ assets/
COPY audio/ audio/
COPY booking/ booking/
RUN bun scripts/build.mjs

FROM nginx:alpine
COPY --from=build /site/dist/ /usr/share/nginx/html/
EXPOSE 80
