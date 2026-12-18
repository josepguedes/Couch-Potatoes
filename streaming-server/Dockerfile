FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV HOST=0.0.0.0
# Railway sets PORT; the server reads it (default 8790).
CMD ["node", "src/server.ts"]
