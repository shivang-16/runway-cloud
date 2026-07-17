import { auth, clerkClient } from "@clerk/nextjs/server";

export type GitHubRepo = {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  description: string | null;
  default_branch: string;
  updated_at: string;
};

export async function getGitHubAccessToken(userId: string) {
  const client = await clerkClient();
  const tokens = await client.users.getUserOauthAccessToken(userId, "github");

  return tokens.data[0]?.token ?? null;
}

export async function getGitHubUser(token: string) {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    return null;
  }

  return response.json() as Promise<{
    login: string;
    avatar_url: string;
    html_url: string;
  }>;
}

export async function getGitHubRepos(token: string) {
  const response = await fetch(
    "https://api.github.com/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member",
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      next: { revalidate: 60 },
    },
  );

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || "Failed to fetch GitHub repositories");
  }

  return response.json() as Promise<GitHubRepo[]>;
}

/** Fetch a single repo (includes the live default_branch). */
export async function getGitHubRepository(
  token: string,
  repoFullName: string,
): Promise<GitHubRepo | null> {
  const response = await fetch(
    `https://api.github.com/repos/${repoFullName}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      cache: "no-store",
    },
  );

  if (!response.ok) {
    return null;
  }

  return response.json() as Promise<GitHubRepo>;
}

/**
 * Prefer GitHub's current default branch over a stale DB value.
 */
export async function resolveGitHubDefaultBranch(
  token: string,
  repoFullName: string,
  fallback?: string | null,
): Promise<string> {
  const repo = await getGitHubRepository(token, repoFullName);
  const fromGithub = repo?.default_branch?.trim();
  if (fromGithub) return fromGithub;

  const fromFallback = fallback?.trim();
  if (fromFallback) return fromFallback;

  throw new Error(
    `Could not determine default branch for ${repoFullName}. Check GitHub access and try again.`,
  );
}


export async function getGitHubContextForUser() {
  const { userId } = await auth();

  if (!userId) {
    return { connected: false as const };
  }

  const token = await getGitHubAccessToken(userId);

  if (!token) {
    return { connected: false as const, userId };
  }

  try {
    const [user, repos] = await Promise.all([
      getGitHubUser(token),
      getGitHubRepos(token),
    ]);

    return {
      connected: true as const,
      userId,
      user,
      repos,
    };
  } catch (error) {
    return {
      connected: true as const,
      userId,
      scopeError:
        error instanceof Error
          ? error.message
          : "GitHub token is missing repository permissions.",
    };
  }
}
