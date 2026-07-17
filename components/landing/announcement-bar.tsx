export function AnnouncementBar() {
  return (
    <div className="border-b border-violet-500/20 bg-violet-950/40 py-2 text-center text-xs text-violet-200 sm:text-sm">
      Runway is in early access — deploy from GitHub to a live URL.{" "}
      <a href="#product" className="underline underline-offset-2 hover:text-white">
        See what it does
      </a>
    </div>
  );
}
