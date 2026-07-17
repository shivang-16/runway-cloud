"use client";

import { motion } from "framer-motion";
import { Activity, GitBranch, Globe, ScrollText, Settings2 } from "lucide-react";
import { LogViewer } from "@/components/landing/log-viewer";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: GitBranch,
    title: "Deploy from GitHub",
    description:
      "Connect a repo, pick a branch, and Runway clones, builds, and runs it on your runtime host.",
  },
  {
    icon: Globe,
    title: "Live subdomain URLs",
    description:
      "Each project gets a public URL on your domain — nginx routes traffic to the container automatically.",
  },
  {
    icon: Settings2,
    title: "Env vars & build settings",
    description:
      "Store secrets encrypted, set root directory and app port, then redeploy when you change them.",
  },
  {
    icon: ScrollText,
    title: "Deployment & runtime logs",
    description:
      "Watch build output stream live, then pull container logs from the dashboard anytime.",
  },
  {
    icon: Activity,
    title: "Host usage & metrics",
    description:
      "See CPU, memory, disk, and network on your shared runtime — summary on projects, charts on Usage.",
  },
];

export function ProductSection() {
  return (
    <section id="product" className="scroll-mt-24 py-16 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.5 }}
        className="mx-auto max-w-2xl text-center"
      >
        <Badge variant="default">What Runway does</Badge>
        <h2 className="font-serif mt-4 text-3xl text-white sm:text-4xl md:text-5xl">
          From GitHub to a live URL
        </h2>
        <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
          Connect a repo, deploy a container, get a subdomain. Manage env vars,
          stream logs, and watch host usage — what ships today.
        </p>
      </motion.div>

      <div className="mx-auto mt-14 grid max-w-5xl gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature, i) => (
          <motion.div
            key={feature.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: i * 0.08 }}
            className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-5 text-left"
          >
            <feature.icon className="h-5 w-5 text-zinc-500" strokeWidth={1.5} />
            <h3 className="mt-3 text-sm font-medium text-white">
              {feature.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-500">
              {feature.description}
            </p>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="mx-auto mt-16 max-w-4xl"
      >
        <LogViewer />
      </motion.div>
    </section>
  );
}
