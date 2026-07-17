/**
 * Remote-side auto Dockerfile generator.
 * Runs on the runtime host AFTER git clone so it can inspect the real repo
 * (package.json scripts, lockfiles, frameworks) instead of guessing from filenames.
 */
export function buildAutoDockerfileGeneratorScript(): string {
  return `
python3 - <<'PY'
import json, os, glob

def has(*names):
    return any(os.path.exists(n) for n in names)

def read_pkg(path="package.json"):
    if not os.path.exists(path):
        return None
    with open(path) as f:
        return json.load(f)

def write(text):
    with open("Dockerfile", "w") as f:
        f.write(text.strip() + "\\n")
    print("Wrote Dockerfile")
    print(text.strip())

# Prefer repo Dockerfile if user already has one
if has("Dockerfile"):
    print("Using repository Dockerfile")
    raise SystemExit(0)

with open(".dockerignore", "w") as f:
    f.write(".git\\n**/node_modules\\n**/.next\\n**/dist\\n**/.turbo\\n")

# --- Python ---
if has("requirements.txt", "pyproject.toml"):
    write("""
FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gcc && rm -rf /var/lib/apt/lists/*
COPY requirements.txt* pyproject.toml* ./
RUN if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt; \\
    elif [ -f pyproject.toml ]; then pip install --no-cache-dir .; fi
COPY . .
ENV PORT=3000
EXPOSE 3000
CMD ["sh", "-c", "if [ -f main.py ]; then python main.py; elif [ -f app.py ]; then python app.py; elif [ -f manage.py ]; then python manage.py runserver 0.0.0.0:3000; else gunicorn -b 0.0.0.0:3000 app:app; fi"]
""")
    raise SystemExit(0)

# --- Go ---
if has("go.mod"):
    write("""
FROM golang:1.22-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app .
FROM alpine:3.20
WORKDIR /app
COPY --from=build /out/app /app/app
ENV PORT=3000
EXPOSE 3000
CMD ["/app/app"]
""")
    raise SystemExit(0)

# --- Static HTML only ---
if has("index.html") and not has("package.json"):
    write("""
FROM nginx:alpine
COPY . /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
""")
    # Map note: container listens on 80 — deploy script expects 3000.
    # Prefer serve on 3000 for consistency:
    write("""
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install -g serve
EXPOSE 3000
CMD ["serve", "-s", ".", "-l", "3000"]
""")
    raise SystemExit(0)

# --- Node / JS ---
pkg = read_pkg()
if not pkg:
    raise SystemExit("Unsupported project: no package.json / known stack found")

deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
scripts = pkg.get("scripts", {})
has_start = "start" in scripts
has_build = "build" in scripts
has_preview = "preview" in scripts
is_next = "next" in deps
is_vite = (
    "vite" in deps
    or has("vite.config.js", "vite.config.ts", "vite.config.mjs", "vite.config.cjs")
)
is_nuxt = "nuxt" in deps
uses_pnpm = has("pnpm-lock.yaml", "pnpm-workspace.yaml")
uses_yarn = has("yarn.lock") and not uses_pnpm
is_mono = has("pnpm-workspace.yaml", "turbo.json", "nx.json", "lerna.json")

# Detect primary monorepo app (prefer explicit Runway hint from root directory)
app_filter = ""
if os.path.exists(".runway-package-filter"):
    with open(".runway-package-filter") as f:
        app_filter = f.read().strip()
if is_mono and not app_filter:
    for candidate in ("web", "app", "frontend", "client", "main"):
        if os.path.isdir(f"apps/{candidate}") or os.path.isdir(f"packages/{candidate}"):
            app_filter = candidate
            break
    if not app_filter and os.path.isdir("apps"):
        kids = sorted(os.listdir("apps"))
        if kids:
            app_filter = kids[0]
    if not app_filter:
        app_filter = "web"
if is_mono:
    print(f"Monorepo detected — deploying package: {app_filter}")

# Alpine has no Python; packages like youtube-dl-exec fail postinstall without this.
# Also install python3 for deps that actually need it at runtime/build.
node_base = """FROM node:20-alpine
RUN apk add --no-cache libc6-compat git python3
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
WORKDIR /app"""

if uses_pnpm:
    install = "RUN npm install -g pnpm && (pnpm install --frozen-lockfile || pnpm install)"
elif uses_yarn:
    install = "RUN yarn install --frozen-lockfile || yarn install"
else:
    install = "RUN npm ci || npm install"

# Monorepo path — install only the target package graph when possible
if is_mono and uses_pnpm:
    install = (
        "RUN npm install -g pnpm && "
        f"(pnpm install --frozen-lockfile --filter={app_filter}... || "
        f"pnpm install --filter={app_filter}... || "
        "pnpm install --frozen-lockfile || pnpm install)"
    )
    if has("turbo.json"):
        build = f"RUN pnpm exec turbo run build --filter={app_filter}"
    else:
        build = f"RUN pnpm --filter={app_filter}... build"
    # Prefer start on filter; fall back to serve dist inside that package
    cmd = f'CMD ["pnpm", "--filter={app_filter}", "start"]'
    write(f"""
{node_base}
COPY . .
{install}
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
{build}
EXPOSE 3000
{cmd}
""")
    raise SystemExit(0)

# Next.js
if is_next:
    build = "RUN npm run build" if has_build else "RUN npx next build"
    if uses_pnpm:
        build = "RUN pnpm run build" if has_build else "RUN pnpm exec next build"
        start = 'CMD ["pnpm", "start"]' if has_start else 'CMD ["pnpm", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3000"]'
    elif uses_yarn:
        build = "RUN yarn build" if has_build else "RUN yarn next build"
        start = 'CMD ["yarn", "start"]' if has_start else 'CMD ["yarn", "next", "start", "-H", "0.0.0.0", "-p", "3000"]'
    else:
        start = 'CMD ["npm", "start"]' if has_start else 'CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]'
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
{build}
EXPOSE 3000
{start}
""")
    raise SystemExit(0)

# Vite / CRA / static SPA — build then serve dist/build
if is_vite or (has_build and not has_start) or has("index.html"):
    if uses_pnpm:
        build = "RUN pnpm run build" if has_build else "RUN pnpm exec vite build"
    elif uses_yarn:
        build = "RUN yarn build" if has_build else "RUN yarn vite build"
    else:
        build = "RUN npm run build" if has_build else "RUN npx vite build"
    # Prefer dist (vite), then build (CRA)
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
{build}
RUN npm install -g serve
EXPOSE 3000
CMD ["sh", "-c", "if [ -d dist ]; then serve -s dist -l 3000; elif [ -d build ]; then serve -s build -l 3000; else serve -s . -l 3000; fi"]
""")
    raise SystemExit(0)

# Generic Node with start script
if has_start:
    if uses_pnpm:
        build = "RUN pnpm run build" if has_build else "RUN true"
        start = 'CMD ["pnpm", "start"]'
    elif uses_yarn:
        build = "RUN yarn build" if has_build else "RUN true"
        start = 'CMD ["yarn", "start"]'
    else:
        build = "RUN npm run build" if has_build else "RUN true"
        start = 'CMD ["npm", "start"]'
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
{build}
EXPOSE 3000
{start}
""")
    raise SystemExit(0)

# Last resort: preview or node index
if has_preview:
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
RUN npm run build || true
RUN npm install -g serve
EXPOSE 3000
CMD ["serve", "-s", "dist", "-l", "3000"]
""")
    raise SystemExit(0)

write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV PORT=3000
EXPOSE 3000
CMD ["node", "index.js"]
""")
PY
`.trim();
}
