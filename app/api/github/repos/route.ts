import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import {
  getGitHubAccessToken,
  getGitHubRepos,
  getGitHubUser,
} from "@/lib/github/server";

export async function GET() {
  const { userId } = await auth();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = await getGitHubAccessToken(userId);

  if (!token) {
    return NextResponse.json(
      {
        connected: false,
        message: "GitHub account not connected. Sign in with GitHub first.",
      },
      { status: 404 },
    );
  }

  try {
    const [user, repos] = await Promise.all([
      getGitHubUser(token),
      getGitHubRepos(token),
    ]);

    return NextResponse.json({
      connected: true,
      user,
      repos,
    });
  } catch (error) {
    return NextResponse.json(
      {
        connected: true,
        error:
          error instanceof Error
            ? error.message
            : "Failed to access GitHub repositories",
        hint:
          "Add custom GitHub OAuth credentials in Clerk with repo scope enabled.",
      },
      { status: 403 },
    );
  }
}
