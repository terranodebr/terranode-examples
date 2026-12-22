FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
# "docker run ... integracao prepare" runs prepare.js.
ENTRYPOINT ["node"]
