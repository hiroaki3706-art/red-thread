FROM node:24-alpine

WORKDIR /app
RUN mkdir -p /data && chown node:node /data

COPY --chown=node:node server.mjs ./

USER node

ENV HOST=0.0.0.0 \
    PORT=8787 \
    LOG_DIR=/data \
    MAX_BODY_BYTES=512 \
    MAX_LOG_BYTES=1048576 \
    MAX_LOG_FILES=7

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
