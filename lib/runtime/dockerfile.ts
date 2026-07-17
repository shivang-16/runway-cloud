export function buildGeneratedDockerfile(rootFiles: string[]): string {
  const usesPnpm =
    rootFiles.includes("pnpm-lock.yaml") || rootFiles.includes("pnpm-workspace.yaml");
  const usesYarn = rootFiles.includes("yarn.lock");

  const installStep = usesPnpm
    ? `RUN npm install -g pnpm && pnpm install --frozen-lockfile || pnpm install`
    : usesYarn
      ? `RUN yarn install --frozen-lockfile || yarn install`
      : `RUN npm ci || npm install`;

  const buildStep = usesPnpm
    ? `RUN pnpm run build`
    : usesYarn
      ? `RUN yarn build`
      : `RUN npm run build`;

  const startCmd = usesPnpm
    ? `CMD ["pnpm", "start"]`
    : usesYarn
      ? `CMD ["yarn", "start"]`
      : `CMD ["npm", "start"]`;

  return [
    "FROM node:20-alpine",
    "RUN apk add --no-cache libc6-compat git",
    "WORKDIR /app",
    "COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./",
    installStep,
    "COPY . .",
    "ENV NEXT_TELEMETRY_DISABLED=1",
    "ENV PORT=3000",
    "ENV HOSTNAME=0.0.0.0",
    buildStep,
    "EXPOSE 3000",
    startCmd,
  ].join("\n");
}
