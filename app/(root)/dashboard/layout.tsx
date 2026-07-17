import { auth } from "@clerk/nextjs/server";
import { syncUserToDatabase } from "@/lib/users/sync";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { userId } = await auth.protect();

  if (userId) {
    await syncUserToDatabase(userId);
  }

  return children;
}
