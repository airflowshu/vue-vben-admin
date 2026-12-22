ARG NODE_IMAGE=node:22-slim
ARG NGINX_IMAGE=nginx:stable-alpine

FROM ${NODE_IMAGE} AS builder

ARG FLEXBOOT4_MODULES=admin,cms,media,sms4j
ARG VITE_ENABLED_MODULES=${FLEXBOOT4_MODULES}
ARG VITE_GLOB_API_URL=/api
ARG VITE_GLOB_FILE_PREVIEW_MODE=auto
ARG VITE_GLOB_FILE_PREVIEW_URL=
ARG VITE_GLOB_FILE_PREVIEW_SOURCE_BASE=

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NODE_OPTIONS="--max-old-space-size=8192"
ENV TZ=Asia/Shanghai
ENV CI=true
ENV FLEXBOOT4_MODULES=${FLEXBOOT4_MODULES}
ENV VITE_ENABLED_MODULES=${VITE_ENABLED_MODULES}
ENV VITE_GLOB_API_URL=${VITE_GLOB_API_URL}
ENV VITE_GLOB_FILE_PREVIEW_MODE=${VITE_GLOB_FILE_PREVIEW_MODE}
ENV VITE_GLOB_FILE_PREVIEW_URL=${VITE_GLOB_FILE_PREVIEW_URL}
ENV VITE_GLOB_FILE_PREVIEW_SOURCE_BASE=${VITE_GLOB_FILE_PREVIEW_SOURCE_BASE}

RUN corepack enable

WORKDIR /app

COPY . /app

RUN --mount=type=cache,id=flexboot4-pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

RUN printf 'VITE_GLOB_API_URL=%s\nVITE_GLOB_FILE_PREVIEW_MODE=%s\nVITE_GLOB_FILE_PREVIEW_URL=%s\nVITE_GLOB_FILE_PREVIEW_SOURCE_BASE=%s\nVITE_ENABLED_MODULES=%s\nVITE_ARCHIVER=false\n' \
      "${VITE_GLOB_API_URL}" "${VITE_GLOB_FILE_PREVIEW_MODE}" "${VITE_GLOB_FILE_PREVIEW_URL}" "${VITE_GLOB_FILE_PREVIEW_SOURCE_BASE}" "${VITE_ENABLED_MODULES}" > apps/web-antd/.env.production.local \
    && pnpm run build:antd

FROM ${NGINX_IMAGE} AS production

ENV TZ=Asia/Shanghai
ENV BACKEND_UPSTREAM=backend:8080
ENV KKFILEVIEW_UPSTREAM=kkfileview:8012
ENV MINIO_UPSTREAM=minio:9000
ENV MINIO_PUBLIC_BUCKET=
ENV FILE_PREVIEW_MODE=auto
ENV FILE_PREVIEW_URL=
ENV FILE_PREVIEW_SOURCE_BASE=http://backend:8080
ENV NGINX_ENVSUBST_FILTER=^(BACKEND_UPSTREAM|KKFILEVIEW_UPSTREAM|MINIO_UPSTREAM|MINIO_PUBLIC_BUCKET)$

RUN rm -rf /etc/nginx/conf.d/default.conf

COPY --from=builder /app/apps/web-antd/dist /usr/share/nginx/html
COPY --from=builder /app/scripts/deploy/nginx.conf /etc/nginx/nginx.conf
COPY --from=builder /app/scripts/deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=builder /app/scripts/deploy/40-flexboot4-runtime-config.sh /docker-entrypoint.d/40-flexboot4-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/40-flexboot4-runtime-config.sh

EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]
