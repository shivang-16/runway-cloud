import { ClerkProvider } from "@clerk/nextjs";
import { ui } from "@clerk/ui";
import { Inter, Playfair_Display } from "next/font/google";
import type { Metadata } from "next";
import { clerkAuthAppearance } from "@/lib/clerk-appearance";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
});

export const metadata: Metadata = {
  title: "Runway — Deploy apps from Git",
  description:
    "Ship software peacefully. Build, deploy, and scale applications with Runway.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <ClerkProvider ui={ui} appearance={clerkAuthAppearance}>
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
