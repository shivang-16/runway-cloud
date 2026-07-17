/**
 * Remote-side auto Dockerfile generator.
 * Runs on the runtime host AFTER git clone so it can inspect the real repo
 * (lockfiles, engines, frameworks) instead of guessing from filenames alone.
 *
 * Supported stacks: Python, Node/JS, Go, Rust, Ruby, Java, PHP, static HTML.
 */
export function buildAutoDockerfileGeneratorScript(): string {
  return `
python3 - <<'PY'
import json, os, re, glob

def has(*names):
    return any(os.path.exists(n) for n in names)

def read_text(path, default=""):
    if not os.path.exists(path):
        return default
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()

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

def major_minor(version, fallback):
    m = re.search(r"(\\d+)\\.(\\d+)", version or "")
    if m:
        return f"{m.group(1)}.{m.group(2)}"
    m = re.search(r"(\\d+)", version or "")
    if m:
        return m.group(1)
    return fallback

# Prefer repo Dockerfile if user already has one
if has("Dockerfile"):
    print("Using repository Dockerfile")
    raise SystemExit(0)

with open(".dockerignore", "w") as f:
    f.write(
        ".git\\n"
        "**/node_modules\\n"
        "**/.next\\n"
        "**/dist\\n"
        "**/.turbo\\n"
        "**/__pycache__\\n"
        "**/.venv\\n"
        "**/venv\\n"
        "**/target\\n"
        "**/.gradle\\n"
        "**/vendor/bundle\\n"
    )

# =============================================================================
# Python — requirements.txt / pyproject.toml / Pipfile / uv.lock
# =============================================================================
if has("requirements.txt", "pyproject.toml", "Pipfile", "uv.lock"):
    def detect_python_version():
        if os.path.exists(".python-version"):
            raw = read_text(".python-version").strip().splitlines()[0].strip()
            mm = major_minor(raw, "")
            if mm:
                return mm
        if os.path.exists("runtime.txt"):
            # Heroku-style: python-3.13.2
            raw = read_text("runtime.txt").strip()
            mm = major_minor(raw, "")
            if mm:
                return mm
        if os.path.exists("pyproject.toml"):
            text = read_text("pyproject.toml")
            m = re.search(r"""requires-python\\s*=\\s*["']([^"']+)["']""", text, re.I)
            if m:
                spec = m.group(1)
                ge = re.search(r">=?\\s*(\\d+)\\.(\\d+)", spec)
                if ge:
                    return f"{ge.group(1)}.{ge.group(2)}"
                nums = re.findall(r"(\\d+)\\.(\\d+)", spec)
                if nums:
                    return f"{nums[0][0]}.{nums[0][1]}"
        return "3.12"

    def detect_python_cmd():
        # Scan common entrypoints + dependency hints
        deps_blob = (
            read_text("requirements.txt")
            + "\\n"
            + read_text("pyproject.toml")
            + "\\n"
            + read_text("Pipfile")
        ).lower()

        # Streamlit
        if "streamlit" in deps_blob:
            for candidate in (
                "app.py", "main.py", "Home.py", "streamlit_app.py",
                "src/app.py", "src/main.py",
            ):
                if os.path.exists(candidate):
                    return f'CMD ["streamlit", "run", "{candidate}", "--server.port=3000", "--server.address=0.0.0.0", "--server.headless=true"]'
            return 'CMD ["streamlit", "run", "app.py", "--server.port=3000", "--server.address=0.0.0.0", "--server.headless=true"]'

        # FastAPI / Starlette via uvicorn
        if "fastapi" in deps_blob or "uvicorn" in deps_blob:
            for mod, attr in (
                ("main", "app"), ("app", "app"), ("main", "main"),
                ("src.main", "app"), ("api", "app"), ("server", "app"),
            ):
                path = mod.replace(".", "/") + ".py"
                if os.path.exists(path) or os.path.exists(mod + ".py"):
                    return f'CMD ["uvicorn", "{mod}:{attr}", "--host", "0.0.0.0", "--port", "3000"]'
            return 'CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "3000"]'

        # Flask
        if "flask" in deps_blob and "fastapi" not in deps_blob:
            if os.path.exists("wsgi.py"):
                return 'CMD ["gunicorn", "-b", "0.0.0.0:3000", "wsgi:app"]'
            if os.path.exists("app.py"):
                return 'CMD ["gunicorn", "-b", "0.0.0.0:3000", "app:app"]'
            if os.path.exists("main.py"):
                return 'CMD ["gunicorn", "-b", "0.0.0.0:3000", "main:app"]'

        # Django
        if has("manage.py") or "django" in deps_blob:
            return 'CMD ["python", "manage.py", "runserver", "0.0.0.0:3000"]'

        # Generic entrypoints
        if has("main.py"):
            return 'CMD ["python", "main.py"]'
        if has("app.py"):
            return 'CMD ["python", "app.py"]'
        if has("server.py"):
            return 'CMD ["python", "server.py"]'
        if has("wsgi.py"):
            return 'CMD ["gunicorn", "-b", "0.0.0.0:3000", "wsgi:app"]'
        return 'CMD ["gunicorn", "-b", "0.0.0.0:3000", "app:app"]'

    py_ver = detect_python_version()
    cmd = detect_python_cmd()
    use_uv = has("uv.lock")
    print(f"Detected Python {py_ver} (uv={use_uv})")

    # Wrap process CMD with uv run when using a uv project
    if use_uv:
        for bin_name in ("streamlit", "uvicorn", "gunicorn", "python"):
            cmd = cmd.replace(
                f'CMD ["{bin_name}"',
                f'CMD ["uv", "run", "{bin_name}"',
            )

    if use_uv:
        write(f"""
FROM python:{py_ver}-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /uvx /bin/
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ && rm -rf /var/lib/apt/lists/*
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PORT=3000
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project || uv sync --no-dev --no-install-project
COPY . .
RUN uv sync --frozen --no-dev || uv sync --no-dev
EXPOSE 3000
{cmd}
""")
    else:
        write(f"""
FROM python:{py_ver}-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ && rm -rf /var/lib/apt/lists/*
COPY . .
RUN if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt; \\
    elif [ -f Pipfile ]; then pip install --no-cache-dir pipenv && pipenv install --system --deploy; \\
    elif [ -f pyproject.toml ]; then pip install --no-cache-dir .; fi
ENV PORT=3000
EXPOSE 3000
{cmd}
""")
    raise SystemExit(0)

# =============================================================================
# Go
# =============================================================================
if has("go.mod"):
    go_mod = read_text("go.mod")
    m = re.search(r"^go\\s+(\\d+\\.\\d+)", go_mod, re.M)
    go_ver = m.group(1) if m else "1.22"
    print(f"Detected Go {go_ver}")
    write(f"""
FROM golang:{go_ver}-alpine AS build
WORKDIR /src
COPY go.mod go.sum* ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /out/app .
FROM alpine:3.20
RUN apk add --no-cache ca-certificates
WORKDIR /app
COPY --from=build /out/app /app/app
ENV PORT=3000
EXPOSE 3000
CMD ["/app/app"]
""")
    raise SystemExit(0)

# =============================================================================
# Rust
# =============================================================================
if has("Cargo.toml"):
    print("Detected Rust")
    write("""
FROM rust:1-bookworm AS build
WORKDIR /src
COPY . .
RUN cargo install --path . --root /out --locked || cargo install --path . --root /out
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/bin/ /app/bin/
ENV PORT=3000 PATH="/app/bin:$PATH"
EXPOSE 3000
CMD ["sh", "-c", "BIN=$(ls /app/bin | head -n1) && exec /app/bin/$BIN"]
""")
    raise SystemExit(0)

# =============================================================================
# Ruby
# =============================================================================
if has("Gemfile"):
    print("Detected Ruby")
    ruby_ver = "3.3"
    if os.path.exists(".ruby-version"):
        ruby_ver = major_minor(read_text(".ruby-version").strip(), "3.3")
    is_rails = "rails" in read_text("Gemfile").lower() or has("config/application.rb")
    cmd = (
        'CMD ["bash", "-c", "bundle exec rails db:prepare 2>/dev/null; bundle exec rails server -b 0.0.0.0 -p 3000"]'
        if is_rails
        else 'CMD ["bash", "-c", "bundle exec rackup -o 0.0.0.0 -p 3000 || bundle exec puma -b tcp://0.0.0.0:3000"]'
    )
    write(f"""
FROM ruby:{ruby_ver}-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev && rm -rf /var/lib/apt/lists/*
COPY Gemfile Gemfile.lock* ./
RUN bundle install --jobs 4
COPY . .
ENV PORT=3000 RAILS_ENV=production RACK_ENV=production
EXPOSE 3000
{cmd}
""")
    raise SystemExit(0)

# =============================================================================
# Java — Maven / Gradle
# =============================================================================
if has("pom.xml", "build.gradle", "build.gradle.kts"):
    print("Detected Java")
    if has("pom.xml"):
        write("""
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
RUN mvn -q -B dependency:go-offline || true
COPY . .
RUN mvn -q -B package -DskipTests
RUN mkdir -p /out && JAR=$(ls target/*.jar 2>/dev/null | grep -v original | grep -v sources | grep -v javadoc | head -n1) && cp "$JAR" /out/app.jar
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /out/app.jar /app/app.jar
ENV PORT=3000
EXPOSE 3000
CMD ["java", "-jar", "/app/app.jar"]
""")
    else:
        write("""
FROM gradle:8-jdk21 AS build
WORKDIR /src
COPY . .
RUN gradle bootJar --no-daemon || gradle build -x test --no-daemon
RUN mkdir -p /out && JAR=$(ls build/libs/*.jar 2>/dev/null | grep -v plain | grep -v sources | head -n1) && cp "$JAR" /out/app.jar
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /out/app.jar /app/app.jar
ENV PORT=3000
EXPOSE 3000
CMD ["java", "-jar", "/app/app.jar"]
""")
    raise SystemExit(0)

# =============================================================================
# PHP
# =============================================================================
if has("composer.json", "index.php"):
    print("Detected PHP")
    write("""
FROM php:8.3-cli
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git unzip libzip-dev \\
    && docker-php-ext-install zip \\
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock* ./
RUN if [ -f composer.json ]; then composer install --no-dev --optimize-autoloader --no-interaction || composer install --no-interaction; fi
COPY . .
ENV PORT=3000
EXPOSE 3000
CMD ["php", "-S", "0.0.0.0:3000", "-t", "public"]
""")
    # If no public/, serve from root
    if not os.path.isdir("public"):
        write("""
FROM php:8.3-cli
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git unzip libzip-dev \\
    && docker-php-ext-install zip \\
    && rm -rf /var/lib/apt/lists/*
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock* ./
RUN if [ -f composer.json ]; then composer install --no-dev --optimize-autoloader --no-interaction || composer install --no-interaction; fi
COPY . .
ENV PORT=3000
EXPOSE 3000
CMD ["php", "-S", "0.0.0.0:3000", "-t", "."]
""")
    raise SystemExit(0)

# =============================================================================
# Static HTML only
# =============================================================================
if has("index.html") and not has("package.json"):
    print("Detected static HTML")
    write("""
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install -g serve
EXPOSE 3000
CMD ["serve", "-s", ".", "-l", "3000"]
""")
    raise SystemExit(0)

# =============================================================================
# Node / JS / TS
# =============================================================================
pkg = read_pkg()
if not pkg:
    raise SystemExit("Unsupported project: no known stack found (add a Dockerfile or use Python/Node/Go/Rust/Ruby/Java/PHP)")

deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
scripts = pkg.get("scripts", {})
engines = pkg.get("engines", {}) or {}
has_start = "start" in scripts
has_build = "build" in scripts
has_preview = "preview" in scripts
is_next = "next" in deps
is_vite = (
    "vite" in deps
    or has("vite.config.js", "vite.config.ts", "vite.config.mjs", "vite.config.cjs")
)
is_nuxt = "nuxt" in deps
is_remix = "@remix-run/react" in deps or "@remix-run/node" in deps
is_astro = "astro" in deps
is_sveltekit = "@sveltejs/kit" in deps
uses_pnpm = has("pnpm-lock.yaml", "pnpm-workspace.yaml")
uses_yarn = has("yarn.lock") and not uses_pnpm
uses_bun = has("bun.lockb", "bun.lock")
is_mono = has("pnpm-workspace.yaml", "turbo.json", "nx.json", "lerna.json")

node_ver = major_minor(str(engines.get("node", "")), "20")
# engines.node can be ">=18" — major_minor may return "18"; node images want 18/20/22
if node_ver.isdigit():
    node_tag = node_ver
else:
    node_tag = node_ver.split(".")[0] if "." in node_ver else "20"
# Keep on current LTS line if weird
if node_tag not in ("18", "20", "22", "24"):
    node_tag = "20"

print(f"Detected Node {node_tag}")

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
        kids = [k for k in sorted(os.listdir("apps")) if not k.startswith(".")]
        if kids:
            app_filter = kids[0]
    if not app_filter:
        app_filter = "web"
if is_mono:
    print(f"Monorepo detected — deploying package: {app_filter}")

node_base = f"""FROM node:{node_tag}-alpine
RUN apk add --no-cache libc6-compat git python3
ENV YOUTUBE_DL_SKIP_PYTHON_CHECK=1
WORKDIR /app"""

if uses_bun:
    install = "RUN npm install -g bun && bun install"
elif uses_pnpm:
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
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* bun.lockb* bun.lock* ./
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

# Nuxt
if is_nuxt:
    build = "RUN npm run build" if has_build else "RUN npx nuxt build"
    if uses_pnpm:
        build = "RUN pnpm run build" if has_build else "RUN pnpm exec nuxt build"
        start = 'CMD ["pnpm", "start"]' if has_start else 'CMD ["node", ".output/server/index.mjs"]'
    else:
        start = 'CMD ["npm", "start"]' if has_start else 'CMD ["node", ".output/server/index.mjs"]'
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV PORT=3000 HOST=0.0.0.0 NITRO_PORT=3000 NITRO_HOST=0.0.0.0
{build}
EXPOSE 3000
{start}
""")
    raise SystemExit(0)

# Remix / Astro / SvelteKit — build + start when available, else serve
if is_remix or is_astro or is_sveltekit:
    if uses_pnpm:
        build = "RUN pnpm run build" if has_build else "RUN true"
        start = 'CMD ["pnpm", "start"]' if has_start else 'CMD ["pnpm", "preview", "--host", "0.0.0.0", "--port", "3000"]'
    elif uses_yarn:
        build = "RUN yarn build" if has_build else "RUN true"
        start = 'CMD ["yarn", "start"]' if has_start else 'CMD ["yarn", "preview", "--host", "0.0.0.0", "--port", "3000"]'
    else:
        build = "RUN npm run build" if has_build else "RUN true"
        start = 'CMD ["npm", "start"]' if has_start else 'CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "3000"]'
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* ./
{install}
COPY . .
ENV PORT=3000 HOST=0.0.0.0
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
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* bun.lockb* bun.lock* ./
{install}
COPY . .
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
{build}
RUN npm install -g serve
EXPOSE 3000
CMD ["sh", "-c", "if [ -d dist ]; then serve -s dist -l 3000; elif [ -d build ]; then serve -s build -l 3000; elif [ -d out ]; then serve -s out -l 3000; else serve -s . -l 3000; fi"]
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
    elif uses_bun:
        build = "RUN bun run build" if has_build else "RUN true"
        start = 'CMD ["bun", "run", "start"]'
    else:
        build = "RUN npm run build" if has_build else "RUN true"
        start = 'CMD ["npm", "start"]'
    write(f"""
{node_base}
COPY package.json package-lock.json* pnpm-lock.yaml* yarn.lock* bun.lockb* bun.lock* ./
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
