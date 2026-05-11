FROM node:20-bookworm

WORKDIR /app

RUN apt-get update && apt-get install -y git && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY src ./src
COPY tsconfig.json vitest.config.ts ./
COPY .env ./
COPY .gitignore ./
COPY start.sh ./
RUN chmod +x ./start.sh

RUN npm run build

ENV DATABASE_URL="file:./dev.db"

RUN git config --global init.defaultBranch main
RUN git config --global user.name "Docker"
RUN git config --global user.email "docker@example.com"
RUN git init
RUN git add -A
RUN git commit -m "Initial commit"

EXPOSE 3000

CMD ["./start.sh"]