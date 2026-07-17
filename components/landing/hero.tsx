"use client";

import { SignUpButton } from "@clerk/nextjs";
import { motion } from "framer-motion";
import { ArrowRight, Bot } from "lucide-react";
import { DashboardPreview } from "@/components/landing/dashboard-preview";
import { Button } from "@/components/ui/button";

export function Hero() {
  return (
    <section className="hero-sky relative overflow-hidden pb-8 pt-16 sm:pb-16 sm:pt-24">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute bottom-0 left-0 right-0 h-48 bg-gradient-to-t from-[#0b0c10] to-transparent" />
        <svg
          className="absolute bottom-0 w-full opacity-30"
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d="M0,120 Q360,60 720,100 T1440,80 L1440,200 L0,200 Z"
            fill="#1a1033"
          />
          <path
            d="M0,150 Q360,100 720,130 T1440,110 L1440,200 L0,200 Z"
            fill="#0f1117"
          />
        </svg>
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mx-auto max-w-3xl text-center"
        >
          <h1 className="font-serif text-4xl font-normal tracking-tight text-white sm:text-5xl md:text-6xl lg:text-7xl">
            Ship software peacefully
          </h1>
          <p className="mt-4 text-base text-zinc-400 sm:mt-6 sm:text-lg md:text-xl">
            With the all-in-one intelligent cloud provider
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <SignUpButton mode="redirect">
              <Button size="lg" className="w-full sm:w-auto">
                Deploy <ArrowRight className="h-4 w-4" />
              </Button>
            </SignUpButton>
            <Button variant="outline" size="lg" className="w-full sm:w-auto">
              <Bot className="h-4 w-4" />
              Agents
            </Button>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="relative mx-auto mt-12 max-w-5xl sm:mt-16"
        >
          <DashboardPreview />
        </motion.div>
      </div>
    </section>
  );
}
