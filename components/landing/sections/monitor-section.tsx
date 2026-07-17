"use client";

import { motion } from "framer-motion";
import { Bell, LineChart, ScrollText } from "lucide-react";
import { LogViewer } from "@/components/landing/log-viewer";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: ScrollText,
    title: "Real-time logs and build output",
    description:
      "Stream deployment logs and runtime stdout/stderr from every service.",
  },
  {
    icon: LineChart,
    title: "Metrics and resource usage",
    description:
      "CPU, memory, and network graphs — know exactly what your apps consume.",
  },
  {
    icon: Bell,
    title: "Custom alerts",
    description:
      "Set thresholds and get notified before issues become outages.",
  },
];

export function MonitorSection() {
  return (
    <section id="monitor" className="scroll-mt-24 py-16 sm:py-24">
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-100px" }}
        transition={{ duration: 0.5 }}
        className="max-w-2xl"
      >
        <Badge variant="teal">Monitor and observe</Badge>
        <h2 className="font-serif mt-4 text-3xl text-white sm:text-4xl md:text-5xl">
          Logs, metrics, and alerts in one place. Clarity without the chaos.
        </h2>
        <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
          Monitor resource usage, set custom alerts, and track logs across all
          your services from a single dashboard.{" "}
          <a href="#" className="text-cyan-400 hover:text-cyan-300">
            Learn more →
          </a>
        </p>
      </motion.div>

      <div className="mt-10 grid gap-8 sm:grid-cols-3">
        {features.map((feature, i) => (
          <motion.div
            key={feature.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.1 }}
            className="space-y-2"
          >
            <feature.icon className="h-5 w-5 text-zinc-500" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-white">{feature.title}</h3>
            <p className="text-sm leading-relaxed text-zinc-500">
              {feature.description}
            </p>
          </motion.div>
        ))}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6, delay: 0.15 }}
        className="mt-12"
      >
        <LogViewer />
      </motion.div>
    </section>
  );
}
