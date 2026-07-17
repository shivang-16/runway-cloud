export const FRAMEWORK_PRESETS = [
  "Auto",
  "Next.js",
  "Vite",
  "Create React App",
  "Express",
  "Nuxt",
  "Remix",
  "Astro",
  "Container",
  "Other",
] as const;

export type FrameworkPreset = (typeof FRAMEWORK_PRESETS)[number];

export function isFrameworkPreset(value: string): value is FrameworkPreset {
  return (FRAMEWORK_PRESETS as readonly string[]).includes(value);
}
