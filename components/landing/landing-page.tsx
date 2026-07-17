"use client";

import { AnnouncementBar } from "@/components/landing/announcement-bar";
import { LandingFooter } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { LandingNavbar } from "@/components/landing/navbar";
import { ProductSection } from "@/components/landing/sections/product-section";

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0b0c10]">
      <AnnouncementBar />
      <LandingNavbar />
      <Hero />

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ProductSection />
      </div>

      <LandingFooter />
    </div>
  );
}
