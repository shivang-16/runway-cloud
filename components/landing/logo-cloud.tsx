const logos = [
  "Tripadvisor",
  "Cognizant",
  "Automattic",
  "Duolingo",
  "Mercado Libre",
  "Alchemy",
  "GM",
  "Palantir",
  "Revolut",
  "Hugging Face",
  "Bilt",
  "Clerk",
];

export function LogoCloud() {
  return (
    <section className="relative px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="mx-auto max-w-6xl overflow-hidden rounded-2xl border border-white/5 bg-[#0f1117]/80">
        <div className="relative px-6 py-12 sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute inset-0 opacity-20">
            <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-violet-900/30 to-transparent" />
          </div>
          <div className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {logos.map((logo) => (
              <div
                key={logo}
                className="flex items-center justify-center text-sm font-medium tracking-wide text-zinc-500 transition-colors hover:text-zinc-300"
              >
                {logo}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
