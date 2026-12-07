# One image for the site and for the scheduler that calls its tick. Secrets come from the env at run time.
FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The site runs as `node`, which must own the folder that keeps each giveaway's record and Next's fetch cache.
RUN pnpm build && mkdir -p data .next/cache && chown -R node data .next/cache
USER node
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
