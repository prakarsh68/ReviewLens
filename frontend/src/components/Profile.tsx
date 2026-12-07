import { Link } from "react-router-dom";
import { cx } from "./ui";

/** Placeholder profile until accounts exist. */
export const PROFILE = { name: "Movie Buff", handle: "@moviebuff", joined: "December 2026" };

export function Avatar({ size = 36, className }: { size?: number; className?: string }) {
  const initials = PROFILE.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#fcd535] to-[#f59e0b] font-brand text-[#0a0a0a] ring-2 ring-[var(--surface)]", className)}
      style={{ width: size, height: size, fontSize: size * 0.48, letterSpacing: "0.04em" }}>
      {initials}
    </span>
  );
}

export function ProfileButton({ compact }: { compact?: boolean }) {
  return (
    <Link to="/app/profile" title="Your profile"
      className="group inline-flex h-9 items-center gap-2 rounded-full border border-line bg-card pl-1 pr-3.5 text-[13px] font-semibold text-ink transition hover:border-accent">
      <Avatar size={28} />
      {!compact && <span className="whitespace-nowrap">Your profile</span>}
    </Link>
  );
}
