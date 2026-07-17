import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  turbopack: {
    // Prevent Next from picking a parent lockfile as the workspace root.
    root: projectRoot,
  },
  // ssh2 loads a native crypto binding at runtime; keep it as a real
  // Node `require` instead of letting Turbopack try to bundle it.
  serverExternalPackages: ["ssh2"],
};

export default nextConfig;
