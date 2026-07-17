import { dark } from "@clerk/themes";

export const clerkAuthAppearance = {
  baseTheme: dark,
  variables: {
    colorPrimary: "#7c3aed",
    colorBackground: "#13151a",
    colorInputBackground: "#1a1d24",
    colorInputText: "#f0f0f0",
    colorText: "#f0f0f0",
    colorTextSecondary: "#a1a1aa",
    colorDanger: "#ef4444",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "mx-auto w-full",
    cardBox: "w-full",
    card: "border border-white/10 shadow-2xl shadow-black/50",
    socialButtonsBlockButton: "border border-white/10 h-11",
    formFieldInput: "border-white/10",
    formButtonPrimary: "bg-violet-600 hover:bg-violet-500 normal-case",
    footerActionLink: "text-violet-400 hover:text-violet-300",
  },
};
