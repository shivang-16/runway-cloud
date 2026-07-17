import { getGitHubAccessToken } from "@/lib/github/server";
import { parseExposePorts } from "@/lib/runtime/app-port";
import type { RepoAnalysis } from "@/lib/utho/types";

type GitHubContentItem = {
  name: string;
  type: "file" | "dir";
  path: string;
};

async function githubFetch<T>(
  path: string,
  token: string,
): Promise<T | null> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });

  if (!response.ok) {
    return null;
  }

  return response.json() as Promise<T>;
}

async function fetchFileText(
  repoFullName: string,
  path: string,
  token: string,
  ref: string,
) {
  const data = await githubFetch<{ content?: string; encoding?: string }>(
    `/repos/${repoFullName}/contents/${path}?ref=${encodeURIComponent(ref)}`,
    token,
  );

  if (!data?.content || data.encoding !== "base64") {
    return null;
  }

  return Buffer.from(data.content, "base64").toString("utf8");
}

function detectFromFiles(
  rootFiles: string[],
  fileContents: Record<string, string>,
): Pick<RepoAnalysis, "language" | "framework"> {
  if (rootFiles.includes("package.json")) {
    const pkg = fileContents["package.json"];

    if (pkg) {
      try {
        const parsed = JSON.parse(pkg) as {
          dependencies?: Record<string, string>;
          devDependencies?: Record<string, string>;
        };
        const deps = {
          ...parsed.dependencies,
          ...parsed.devDependencies,
        };

        if (deps.next) return { language: "Node.js", framework: "Next.js" };
        if (deps.nuxt) return { language: "Node.js", framework: "Nuxt" };
        if (deps.astro) return { language: "Node.js", framework: "Astro" };
        if (deps["@sveltejs/kit"])
          return { language: "Node.js", framework: "SvelteKit" };
        if (deps.express) return { language: "Node.js", framework: "Express" };
        if (deps["@remix-run/react"] || deps["@remix-run/node"])
          return { language: "Node.js", framework: "Remix" };
        if (deps.vite) return { language: "Node.js", framework: "Vite" };
        if (deps.react) return { language: "Node.js", framework: "React" };
        if (deps.vue) return { language: "Node.js", framework: "Vue" };
      } catch {
        // ignore parse errors
      }
    }

    return { language: "Node.js", framework: null };
  }

  const isPython =
    rootFiles.includes("requirements.txt") ||
    rootFiles.includes("pyproject.toml") ||
    rootFiles.includes("Pipfile") ||
    rootFiles.includes("uv.lock");

  if (isPython) {
    const blob = (
      (fileContents["requirements.txt"] ?? "") +
      "\n" +
      (fileContents["pyproject.toml"] ?? "")
    ).toLowerCase();

    if (blob.includes("streamlit"))
      return { language: "Python", framework: "Streamlit" };
    if (blob.includes("fastapi"))
      return { language: "Python", framework: "FastAPI" };
    if (blob.includes("django") || rootFiles.includes("manage.py"))
      return { language: "Python", framework: "Django" };
    if (blob.includes("flask"))
      return { language: "Python", framework: "Flask" };
    return { language: "Python", framework: null };
  }

  if (rootFiles.includes("go.mod")) {
    return { language: "Go", framework: null };
  }

  if (rootFiles.includes("Cargo.toml")) {
    return { language: "Rust", framework: null };
  }

  if (rootFiles.includes("Gemfile")) {
    const gem = (fileContents["Gemfile"] ?? "").toLowerCase();
    if (gem.includes("rails")) return { language: "Ruby", framework: "Rails" };
    return { language: "Ruby", framework: null };
  }

  if (rootFiles.includes("pom.xml") || rootFiles.includes("build.gradle") || rootFiles.includes("build.gradle.kts")) {
    return { language: "Java", framework: null };
  }

  if (rootFiles.includes("composer.json") || rootFiles.includes("index.php")) {
    return { language: "PHP", framework: null };
  }

  if (rootFiles.includes("index.html")) {
    return { language: "Static", framework: "HTML" };
  }

  return { language: "Unknown", framework: null };
}

export async function analyzeRepository(input: {
  repoFullName: string;
  defaultBranch: string;
  clerkId: string;
  rootDirectory?: string;
}): Promise<RepoAnalysis> {
  const token = await getGitHubAccessToken(input.clerkId);

  if (!token) {
    throw new Error("GitHub token not available for repository analysis");
  }

  const rootDir = (input.rootDirectory ?? "./")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");

  const contentsPath = rootDir
    ? `/repos/${input.repoFullName}/contents/${rootDir}?ref=${encodeURIComponent(input.defaultBranch)}`
    : `/repos/${input.repoFullName}/contents?ref=${encodeURIComponent(input.defaultBranch)}`;

  const contents = await githubFetch<GitHubContentItem[]>(contentsPath, token);

  const rootFiles = (contents ?? [])
    .filter((item) => item.type === "file")
    .map((item) => item.name);

  const hasDockerfile = rootFiles.includes("Dockerfile");
  const hasDockerCompose =
    rootFiles.includes("docker-compose.yml") ||
    rootFiles.includes("docker-compose.yaml");

  const fileContents: Record<string, string> = {};
  const dockerfilePath = rootDir ? `${rootDir}/Dockerfile` : "Dockerfile";

  const filesToFetch = [
    "package.json",
    "requirements.txt",
    "pyproject.toml",
    "Gemfile",
  ] as const;

  await Promise.all(
    filesToFetch.map(async (name) => {
      if (!rootFiles.includes(name)) return;
      const path = rootDir ? `${rootDir}/${name}` : name;
      const text = await fetchFileText(
        input.repoFullName,
        path,
        token,
        input.defaultBranch,
      );
      if (text) fileContents[name] = text;
    }),
  );

  const dockerfilePreview = hasDockerfile
    ? await fetchFileText(
        input.repoFullName,
        dockerfilePath,
        token,
        input.defaultBranch,
      )
    : null;

  const { language, framework } = detectFromFiles(rootFiles, fileContents);
  const exposed = parseExposePorts(dockerfilePreview);
  const detectedAppPort =
    exposed.length > 0 ? exposed[exposed.length - 1]! : null;

  return {
    language,
    framework,
    hasDockerfile,
    hasDockerCompose,
    rootFiles,
    dockerfilePreview,
    detectedAppPort,
  };
}
