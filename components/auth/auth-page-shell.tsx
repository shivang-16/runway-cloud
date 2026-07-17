import Link from "next/link";
import { TrainFront } from "lucide-react";

export function AuthPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0b0c10]">
      <div className="hero-sky absolute inset-0 opacity-40" aria-hidden />
      <div className="relative mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <Link
          href="/"
          className="mb-8 flex items-center justify-center gap-2 text-white"
        >
          <TrainFront className="h-5 w-5 text-violet-400" />
          <span className="text-lg font-semibold">Runway</span>
        </Link>
        {children}
      </div>
    </div>
  );
}
