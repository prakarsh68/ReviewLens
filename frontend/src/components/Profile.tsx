import { Link } from "react-router-dom";
import { cx } from "./ui";
import { initials, useProfile } from "../profile";

export function Avatar({ size = 36, className }: { size?: number; className?: string }) {
  const p = useProfile();
  const style = { width: size, height: size, fontSize: size * 0.48, letterSpacing: "0.04em" };
  const ring = "shrink-0 rounded-full ring-2 ring-[var(--surface)]";
  if (p.photo) return <img src={p.photo} alt="" className={cx(ring, "object-cover", className)} style={style} />;
  return (
    <span className={cx(ring, "grid place-items-center font-brand text-[#0a0a0a]", className)}
      style={{ ...style, background: `linear-gradient(135deg, ${p.color}, ${p.color}b3)` }}>
      {initials(p.name)}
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

export function ProfileName({ className }: { className?: string }) {
  return <span className={className}>{useProfile().name}</span>;
}
