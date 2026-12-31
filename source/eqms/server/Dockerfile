# eQMS server image: Node.js 22 (LTS) running the REST API and serving the app.
FROM node:22.12.0-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
# Optional LibreOffice for PDF renditions on the server: docker build --build-arg WITH_LIBREOFFICE=true . and set EQMS_SOFFICE=/usr/bin/soffice
ARG WITH_LIBREOFFICE=false
RUN if [ "$WITH_LIBREOFFICE" = "true" ]; then apt-get update && apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress fonts-crosextra-carlito fonts-crosextra-caladea fonts-liberation2 fonts-noto-core && rm -rf /var/lib/apt/lists/*; fi
COPY src ./src
COPY public ./public
RUN useradd --system --uid 10001 eqms && mkdir -p /app/data && chown -R eqms /app/data
USER eqms
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "fetch('http://localhost:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
