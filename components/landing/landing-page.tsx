"use client";

import { useEffect, useRef, useState } from "react";
import { AnnouncementBar } from "@/components/landing/announcement-bar";
import { LandingFooter } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { LandingNavbar } from "@/components/landing/navbar";
import { LogoCloud } from "@/components/landing/logo-cloud";
import { BuildDeploySection } from "@/components/landing/sections/build-deploy-section";
import { MonitorSection } from "@/components/landing/sections/monitor-section";
import { NetworkSection } from "@/components/landing/sections/network-section";
import { ScaleSection } from "@/components/landing/sections/scale-section";
import { MobileSectionIndicator, ScrollRail } from "@/components/landing/scroll-rail";

const sectionIds = ["build", "network", "scale", "monitor"];

export function LandingPage() {
  const featuresRef = useRef<HTMLElement>(null);
  const [activeSection, setActiveSection] = useState("build");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: "-35% 0px -35% 0px", threshold: 0 },
    );

    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-[#0b0c10]">
      <AnnouncementBar />
      <LandingNavbar />
      <Hero />
      <LogoCloud />

      <section
        id="features"
        ref={featuresRef}
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
      >
        <div className="flex gap-8 lg:gap-12">
          <ScrollRail containerRef={featuresRef} />
          <div className="min-w-0 flex-1">
            <MobileSectionIndicator activeId={activeSection} />
            <BuildDeploySection />
            <NetworkSection />
            <ScaleSection />
            <MonitorSection />
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
