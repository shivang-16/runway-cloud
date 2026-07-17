"use client";

import { motion } from "framer-motion";
import { Eye, Sparkles, Wand2 } from "lucide-react";
import { ArchitectureCanvas } from "@/components/landing/architecture-canvas";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: Eye,
    title: "See your infrastructure",
    description: "Visualize every service, connection, and deployment in one canvas.",
  },
  {
    icon: Sparkles,
    title: "Correct config. All the time",
    description: "Auto-detect frameworks and configure builds without manual setup.",
  },
  {
    icon: Wand2,
    title: "Edit anything in context",
    description: "Change env vars, domains, and scaling right from the architecture view.",
  },
];

export function BuildDeploySection() {
  return (
    <section id="build" className="scroll-mt-24 py-16 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.5 }}
        className="max-w-xl"
      >
        <Badge variant="default">Build and deploy</Badge>
        <h2 className="font-serif mt-4 text-3xl text-white sm:text-4xl md:text-5xl">
          Deploy anything without the complexity
        </h2>
        <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
          Connect your repo, Runway handles the rest. Zero-config builds,
          instant deploys, and a live architecture view of your stack.{" "}
          <a href="#" className="text-violet-400 hover:text-violet-300">
            Learn more →
          </a>
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6, delay: 0.1 }}
        className="mt-12"
      >
        <ArchitectureCanvas />
      </motion.div>

      <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature, i) => (
          <motion.div
            key={feature.title}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: i * 0.1 }}
            className="space-y-3"
          >
            <feature.icon className="h-5 w-5 text-zinc-500" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-white">{feature.title}</h3>
            <p className="text-sm leading-relaxed text-zinc-500">
              {feature.description}
            </p>
          </motion.div>
        ))}
      </div>

      <div className="mt-12 border-t border-white/5 pt-8">
        <p className="mb-4 text-xs uppercase tracking-wider text-zinc-600">
          Alternative to
        </p>
        <div className="flex flex-wrap gap-6 text-sm text-zinc-500">
          {["Heroku", "Render", "Fly.io", "Vercel"].map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
