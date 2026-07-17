import { dark } from "@clerk/ui/themes";

/**
 * Clerk appearance via official theme API (no structural CSS).
 * Pin components with `ui` from `@clerk/ui` on ClerkProvider.
 */
export const clerkAuthAppearance = {
  theme: dark,
  variables: {
    colorPrimary: "#8b5cf6",
    colorBackground: "#111111",
    colorInputBackground: "#1a1a1a",
    colorInputText: "#f4f4f5",
    colorText: "#f4f4f5",
    colorTextSecondary: "#a1a1aa",
    colorTextOnPrimaryBackground: "#ffffff",
    colorNeutral: "#f4f4f5",
    colorDanger: "#ef4444",
    colorSuccess: "#34d399",
    colorWarning: "#fbbf24",
    colorModalBackdrop: "rgba(0,0,0,0.72)",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "mx-auto w-full",
    cardBox: "w-full",
    card: "border border-white/10 shadow-2xl shadow-black/50",
    socialButtonsBlockButton: "border border-white/10 h-11",
    formButtonPrimary: "bg-violet-600 hover:bg-violet-500 normal-case",
    footerActionLink: "text-violet-400 hover:text-violet-300",
    avatarBox: "h-7 w-7",
    userButtonPopoverFooter: "hidden",
  },
};

/** Scopes needed so Runway can list/clone private GitHub repos */
export const githubOAuthScopes = ["repo", "read:user", "user:email"] as const;
