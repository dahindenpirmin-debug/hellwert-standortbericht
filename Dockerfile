# Playwright-Image bringt Chromium und alle Systembibliotheken mit; Version = playwright in package.json
FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data
VOLUME /app/data
EXPOSE 3000
USER pwuser
CMD ["node", "server.js"]
