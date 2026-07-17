import {
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import Link from "next/link";
import { TrainFront } from "lucide-react";
import { clerkAuthAppearance, githubOAuthScopes } from "@/lib/clerk-appearance";

export function AuthHeader() {
  return (
    <header className="flex items-center justify-between border-b border-white/10 bg-[#0b0c10]/90 px-6 py-4 backdrop-blur-xl">
      <Link href="/" className="flex items-center gap-2 text-white">
        <TrainFront className="h-5 w-5 text-violet-400" />
        <span className="text-lg font-semibold tracking-tight">Runway</span>
      </Link>

      <nav className="flex items-center gap-3">
        <Show when="signed-out">
          <SignInButton mode="redirect">
            <button className="rounded-md px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/5 hover:text-white">
              Sign in
            </button>
          </SignInButton>
          <SignUpButton mode="redirect">
            <button className="rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
              Sign up with GitHub
            </button>
          </SignUpButton>
        </Show>
        <Show when="signed-in">
          <Link
            href="/dashboard"
            className="text-sm text-zinc-400 hover:text-white"
          >
            Dashboard
          </Link>
          <UserButton
            appearance={clerkAuthAppearance}
            userProfileProps={{
              appearance: clerkAuthAppearance,
              additionalOAuthScopes: {
                github: [...githubOAuthScopes],
              },
            }}
          />
        </Show>
      </nav>
    </header>
  );
}
