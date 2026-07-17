"use client";

import { motion } from "framer-motion";
import { GitBranch, Heart, Shield } from "lucide-react";
import { ServiceCardStack } from "@/components/landing/service-card-stack";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: Heart,
    title: "Private, fast connections by default",
    description:
      "100 Gbps internal networking. Services talk to each other securely without extra config.",
  },
  {
    icon: GitBranch,
    title: "Protocol detection built-in",
    description:
      "HTTP, TCP, gRPC, and WebSockets — Runway detects and routes automatically.",
  },
  {
    icon: Shield,
    title: "SSL and custom domains included",
    description:
      "Automatic HTTPS certificates and one-click custom domain mapping.",
  },
];

export function NetworkSection() {
  return (
    <section id="network" className="scroll-mt-24 py-16 sm:py-24">
      <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5 }}
        >
          <Badge variant="green">Network and connect</Badge>
          <h2 className="font-serif mt-4 text-3xl text-white sm:text-4xl md:text-5xl">
            Instant networking. Zero setup.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
            Private connections, public endpoints, and SSL — all configured
            automatically when you deploy.{" "}
            <a href="#" className="text-emerald-400 hover:text-emerald-300">
              Learn more →
            </a>
          </p>

          <div className="mt-10 space-y-8">
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="flex gap-4"
              >
                <feature.icon
                  className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500"
                  strokeWidth={1.5}
                />
                <div>
                  <h3 className="text-sm font-medium text-white">
                    {feature.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-zinc-500">
                    {feature.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="mt-10 border-t border-white/5 pt-8">
            <p className="mb-4 text-xs uppercase tracking-wider text-zinc-600">
              Alternative to
            </p>
            <div className="flex flex-wrap gap-6 text-sm text-zinc-500">
              {["AWS VPC", "Cloudflare", "Tailscale"].map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="relative"
        >
          <ServiceCardStack variant="network" />
        </motion.div>
      </div>
    </section>
  );
}
