"use client";

import { motion } from "framer-motion";
import { Globe, Sparkles } from "lucide-react";
import { ServiceCardStack } from "@/components/landing/service-card-stack";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: Sparkles,
    title: "Handle more load and traffic",
    description:
      "Scale CPU and RAM with a slider. Add replicas for horizontal scaling in one click.",
  },
  {
    icon: Globe,
    title: "Reach users faster globally",
    description:
      "Run apps closer to your users with multi-region deployments.",
  },
];

export function ScaleSection() {
  return (
    <section id="scale" className="scroll-mt-24 py-16 sm:py-24">
      <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5 }}
          className="order-2 lg:order-1"
        >
          <ServiceCardStack variant="scale" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="order-1 lg:order-2"
        >
          <Badge variant="orange">Scale and grow</Badge>
          <h2 className="font-serif mt-4 text-3xl text-white sm:text-4xl md:text-5xl">
            Grow big without the growing pains
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400 sm:text-lg">
            From a single instance to global deployment — scale without
            rewriting your infrastructure.{" "}
            <a href="#" className="text-orange-400 hover:text-orange-300">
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
              {["Heroku", "Kubernetes", "ECS"].map((name) => (
                <span key={name}>{name}</span>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
