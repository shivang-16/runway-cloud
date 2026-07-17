"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type RailSection = {
  id: string;
  color: string;
  glowColor: string;
};

const sections: RailSection[] = [
  { id: "build", color: "bg-violet-500", glowColor: "shadow-violet-500/60" },
  { id: "network", color: "bg-emerald-500", glowColor: "shadow-emerald-500/60" },
  { id: "scale", color: "bg-orange-500", glowColor: "shadow-orange-500/60" },
  { id: "monitor", color: "bg-cyan-500", glowColor: "shadow-cyan-500/60" },
];

export function ScrollRail({ containerRef }: { containerRef: React.RefObject<HTMLElement | null> }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  const dotTop = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = sections.findIndex((s) => s.id === entry.target.id);
            if (index >= 0) setActiveIndex(index);
          }
        });
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0 },
    );

    sections.forEach(({ id }) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [containerRef]);

  const active = sections[activeIndex] ?? sections[0];

  return (
    <div
      ref={railRef}
      className="sticky top-32 hidden h-[calc(100vh-8rem)] w-12 shrink-0 lg:block"
    >
      <div className="relative mx-auto h-full w-px bg-white/10">
        <motion.div
          className={cn(
            "absolute left-1/2 h-3 w-3 -translate-x-1/2 rounded-full shadow-lg rail-glow",
            active.color,
            active.glowColor,
          )}
          style={{ top: dotTop }}
        />
        {sections.map((section, i) => (
          <div
            key={section.id}
            className={cn(
              "absolute left-1/2 h-2 w-2 -translate-x-1/2 rounded-full transition-all duration-300",
              section.color,
              i <= activeIndex ? "opacity-100" : "opacity-30",
            )}
            style={{ top: `${(i / (sections.length - 1)) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function MobileSectionIndicator({ activeId }: { activeId: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-4 lg:hidden">
      {sections.map((section) => (
        <div
          key={section.id}
          className={cn(
            "h-1.5 rounded-full transition-all duration-300",
            section.id === activeId
              ? cn("w-6", section.color)
              : "w-1.5 bg-white/20",
          )}
        />
      ))}
    </div>
  );
}
