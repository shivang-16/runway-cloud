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
        if (deps.express) return { language: "Node.js", framework: "Express" };
        if (deps["@remix-run/react"])
          return { language: "Node.js", framework: "Remix" };
        if (deps.react) return { language: "Node.js", framework: "React" };
        if (deps.vue) return { language: "Node.js", framework: "Vue" };
      } catch {
        // ignore parse errors
      }
    }

    return { language: "Node.js", framework: null };
  }

  if (rootFiles.includes("requirements.txt") || rootFiles.includes("pyproject.toml")) {
    return { language: "Python", framework: null };
  }

  if (rootFiles.includes("go.mod")) {
    return { language: "Go", framework: null };
  }

  if (rootFiles.includes("Cargo.toml")) {
    return { language: "Rust", framework: null };
  }

  if (rootFiles.includes("Gemfile")) {
    return { language: "Ruby", framework: "Rails" };
  }

  if (rootFiles.includes("pom.xml") || rootFiles.includes("build.gradle")) {
    return { language: "Java", framework: null };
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
  const packagePath = rootDir ? `${rootDir}/package.json` : "package.json";
  const dockerfilePath = rootDir ? `${rootDir}/Dockerfile` : "Dockerfile";

  if (rootFiles.includes("package.json")) {
    const text = await fetchFileText(
      input.repoFullName,
      packagePath,
      token,
      input.defaultBranch,
    );
    if (text) fileContents["package.json"] = text;
  }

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
