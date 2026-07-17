import { clerkClient } from "@clerk/nextjs/server";
import { connectDB } from "@/lib/db";
import {
  getGitHubAccessToken,
  getGitHubUser,
} from "@/lib/github/server";
import { User } from "@/models/user";

export async function syncUserToDatabase(clerkId: string) {
  await connectDB();

  const client = await clerkClient();
  const clerkUser = await client.users.getUser(clerkId);

  const email =
    clerkUser.emailAddresses.find(
      (entry) => entry.id === clerkUser.primaryEmailAddressId,
    )?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress ??
    "";

  const githubAccount = clerkUser.externalAccounts.find(
    (account) => account.provider === "github",
  );

  let githubProfile: {
    id: number;
    username: string;
    avatarUrl: string;
    profileUrl: string;
    connectedAt: Date;
    scopes: string[];
  } | null = null;

  if (githubAccount) {
    const token = await getGitHubAccessToken(clerkId);
    const profile = token ? await getGitHubUser(token) : null;

    githubProfile = {
      id: Number(githubAccount.providerUserId),
      username: profile?.login ?? githubAccount.username ?? "",
      avatarUrl: profile?.avatar_url ?? githubAccount.imageUrl ?? "",
      profileUrl: profile?.html_url ?? "",
      connectedAt: githubAccount.verification?.status === "verified"
        ? new Date()
        : new Date(),
      scopes: githubAccount.approvedScopes
        ? githubAccount.approvedScopes.split(" ")
        : [],
    };
  }

  const user = await User.findOneAndUpdate(
    { clerkId },
    {
      clerkId,
      email,
      firstName: clerkUser.firstName ?? undefined,
      lastName: clerkUser.lastName ?? undefined,
      imageUrl: clerkUser.imageUrl ?? undefined,
      ...(githubProfile ? { github: githubProfile } : {}),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  return user;
}
