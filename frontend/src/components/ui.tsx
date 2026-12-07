import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertCircle, ChevronDown, Loader2, Moon, Sun } from "lucide-react";
import { pct } from "../api";
import { useTheme } from "../theme";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ layout */
export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string; title: ReactNode; description?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="mb-10 flex flex-wrap items-end justify-between gap-6">
      <div className="max-w-2xl">
        {eyebrow && (
          <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent-text">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />{eyebrow}
          </div>
        )}
        <h1 className="font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] text-ink">{title}</h1>
        {description && <p className="mt-3 text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className, pad = true, interactive }: {
  children: ReactNode; className?: string; pad?: boolean; interactive?: boolean;
}) {
  return (
    <section className={cx(
      "rounded-2xl border border-line bg-card shadow-[var(--shadow)]",
      pad && "p-6 sm:p-7",
      interactive && "transition-all duration-300 hover:-translate-y-0.5 hover:border-subtle",
      className,
    )}>
      {children}
    </section>
  );
}

export function CardTitle({ title, subtitle, right, className }: {
  title: ReactNode; subtitle?: ReactNode; right?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("mb-6 flex flex-wrap items-start justify-between gap-4", className)}>
      <div className="min-w-0">
        <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {subtitle && <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Stat({ label, value, hint, icon, accent }: {
  label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; accent?: boolean;
}) {
  return (
    <Card className={cx("flex flex-col justify-between", accent && "border-accent/40")}>
      <div className="flex items-center justify-between text-[12.5px] font-medium text-muted">
        <span>{label}</span>
        {icon && <span className={accent ? "text-accent-text" : "text-subtle"}>{icon}</span>}
      </div>
      <div className={cx("mt-4 font-display text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums", accent ? "text-accent-text" : "text-ink")}>{value}</div>
      {hint && <div className="mt-2.5 text-[12.5px] text-subtle">{hint}</div>}
    </Card>
  );
}

export function Section({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">{title}</div>
      {children}
    </div>
  );
}

/** Fades content in the first time it scrolls into view. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={cx("reveal", inView && "in", className)} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}

/* ----------------------------------------------------------------- controls */
export function Button({ children, onClick, variant = "primary", disabled, type = "button", className, size = "md" }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "ghost" | "dark"; disabled?: boolean;
  type?: "button" | "submit"; className?: string; size?: "sm" | "md" | "lg";
}) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cx(
      "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]",
      size === "sm" && "h-8 rounded-lg px-3 text-[12.5px]",
      size === "md" && "h-10 px-4 text-[13.5px]",
      size === "lg" && "h-12 px-6 text-[15px]",
      variant === "primary" && "bg-accent text-accent-ink hover:bg-accent-hover hover:shadow-[0_0_0_4px_var(--accent-soft)]",
      variant === "secondary" && "border border-line bg-card text-ink hover:border-subtle hover:bg-raise",
      variant === "ghost" && "text-muted hover:bg-raise hover:text-ink",
      variant === "dark" && "bg-ink text-canvas hover:opacity-90",
      className,
    )}>
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: "sm" | "md";
}) {
  return (
    <div className="scrollbar-thin inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-raise p-1">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cx(
          "whitespace-nowrap rounded-lg font-medium transition-all duration-200",
          size === "md" ? "px-3.5 py-1.5 text-[13px]" : "px-2.5 py-1 text-[12px]",
          value === o.value ? "bg-card text-ink shadow-[0_1px_3px_rgba(0,0,0,0.25)]" : "text-muted hover:text-ink",
        )}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Underlined tabs: the main decluttering tool, one concern per tab. */
export function Tabs<T extends string>({ value, onChange, tabs, className }: {
  value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode; count?: ReactNode }[]; className?: string;
}) {
  return (
    <div className={cx("scrollbar-thin mb-6 flex gap-1 overflow-x-auto border-b border-line", className)}>
      {tabs.map((t) => (
        <button key={t.value} onClick={() => onChange(t.value)} className={cx(
          "relative -mb-px inline-flex items-center gap-2 whitespace-nowrap px-3.5 pb-3 pt-1 text-[13.5px] font-medium transition-colors",
          value === t.value ? "text-ink" : "text-subtle hover:text-ink",
        )}>
          {t.label}
          {t.count != null && <span className="rounded-md bg-raise px-1.5 py-0.5 text-[11px] tabular-nums text-muted">{t.count}</span>}
          <span className={cx("absolute inset-x-2 -bottom-px h-[2px] rounded-full transition-all duration-300", value === t.value ? "bg-accent" : "bg-transparent")} />
        </button>
      ))}
    </div>
  );
}

export function Disclosure({ title, children, defaultOpen = false }: { title: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-2xl border border-line bg-card">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left text-[14px] font-medium text-ink">
        {title}
        <ChevronDown className={cx("h-4 w-4 text-subtle transition-transform duration-300", open && "rotate-180")} />
      </button>
      <div className={cx("grid transition-all duration-300", open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
        <div className="overflow-hidden"><div className="border-t border-line px-6 py-5">{children}</div></div>
      </div>
    </div>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea {...props} className={cx(
      "w-full resize-none rounded-xl border border-line bg-raise px-4 py-3.5 text-[15px] leading-relaxed text-ink placeholder:text-subtle",
      "outline-none transition focus:border-accent focus:bg-card focus:shadow-[0_0_0_4px_var(--accent-soft)]",
      props.className,
    )} />
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input {...props} className={cx(
      "h-11 w-full rounded-xl border border-line bg-raise px-4 text-[14px] text-ink placeholder:text-subtle",
      "outline-none transition focus:border-accent focus:bg-card focus:shadow-[0_0_0_4px_var(--accent-soft)]",
      props.className,
    )} />
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  return (
    <button onClick={toggle} aria-label="Toggle colour theme" title={theme === "dark" ? "Light mode" : "Dark mode"}
      className={cx("grid h-9 w-9 place-items-center rounded-xl border border-line bg-card text-muted transition hover:text-ink", className)}>
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

/* ------------------------------------------------------------------ display */
export function Badge({ children, tone = "neutral", className }: {
  children: ReactNode; tone?: "neutral" | "pos" | "neg" | "accent" | "outline" | "mixed"; className?: string;
}) {
  return (
    <span className={cx(
      "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-0.5 text-[12px] font-medium",
      tone === "neutral" && "bg-raise text-ink-2",
      tone === "pos" && "bg-pos-soft text-pos-text",
      tone === "neg" && "bg-neg-soft text-neg-text",
      tone === "mixed" && "bg-raise-2 text-ink-2",
      tone === "accent" && "bg-accent-soft text-accent-text",
      tone === "outline" && "border border-line text-muted",
      className,
    )}>
      {children}
    </span>
  );
}

export function SentimentBadge({ label, className }: { label: "positive" | "negative" | "mixed" | number; className?: string }) {
  const kind = label === 1 ? "positive" : label === 0 ? "negative" : label;
  return (
    <Badge tone={kind === "positive" ? "pos" : kind === "negative" ? "neg" : "mixed"} className={className}>
      <span className={cx("h-1.5 w-1.5 rounded-full", kind === "positive" ? "bg-pos" : kind === "negative" ? "bg-neg" : "bg-subtle")} />
      {kind === "positive" ? "Positive" : kind === "negative" ? "Negative" : "Mixed"}
    </Badge>
  );
}

/** Two-sided bar for P(positive): negative share on the left, positive on the right, 2px gap. */
export function PolarityBar({ positive, height = 6 }: { positive: number; height?: number }) {
  return (
    <div className="flex w-full gap-[2px] overflow-hidden rounded-full" style={{ height }}>
      <div className="rounded-l-full bg-neg transition-all duration-700" style={{ width: `${(1 - positive) * 100}%` }} />
      <div className="rounded-r-full bg-pos transition-all duration-700" style={{ width: `${positive * 100}%` }} />
    </div>
  );
}

export function Meter({ value, color, height = 6 }: { value: number; color?: string; height?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-raise-2" style={{ height }}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color ?? "var(--ink-2)" }} />
    </div>
  );
}

export function ConfidenceRow({ positive }: { positive: number }) {
  const isPos = positive >= 0.5;
  return (
    <div className="flex items-center gap-3">
      <div className="w-24"><PolarityBar positive={positive} /></div>
      <span className="w-11 text-right text-[12.5px] tabular-nums text-muted">{pct(isPos ? positive : 1 - positive, 0)}</span>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />{i.label}
        </span>
      ))}
    </div>
  );
}

export function ChartTooltip({ active, payload, label, format = (v: number) => v.toLocaleString() }: {
  active?: boolean; payload?: { name: string; value: number; color?: string; payload?: { fill?: string } }[];
  label?: string | number; format?: (v: number) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-2 text-[12.5px] shadow-[0_12px_32px_rgba(0,0,0,0.3)]">
      {label != null && label !== "" && <div className="mb-1 font-medium text-ink">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color ?? p.payload?.fill }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-ink">{format(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line bg-raise px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}

/* ------------------------------------------------------------------- states */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cx("skeleton", className)} style={style} />;
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return <div className="space-y-4">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}</div>;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-4 w-4 animate-spin", className)} />;
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-neg/30 bg-neg-soft px-4 py-3 text-[13.5px] text-neg-text">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{message}</span>
    </div>
  );
}

export function Empty({ icon, title, text, children }: { icon?: ReactNode; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
      {icon && <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent-text">{icon}</div>}
      <div className="text-[15px] font-semibold text-ink">{title}</div>
      {text && <div className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-muted">{text}</div>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

/** "RL" monogram on a yellow film frame, with sprocket holes along the top and bottom. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} role="img" aria-label="ReviewLens" className="shrink-0 drop-shadow-[0_4px_14px_rgba(252,213,53,0.25)]">
      <rect width="40" height="40" rx="10" fill="#fcd535" />
      {[7, 14, 21, 28].map((x) => <rect key={`t${x}`} x={x} y="3.2" width="4" height="2.6" rx="0.8" fill="#0a0a0a" opacity=".85" />)}
      {[7, 14, 21, 28].map((x) => <rect key={`b${x}`} x={x} y="34.2" width="4" height="2.6" rx="0.8" fill="#0a0a0a" opacity=".85" />)}
      <text x="20" y="29.2" textAnchor="middle" fontFamily="'Bebas Neue', Impact, sans-serif" fontSize="24" letterSpacing="0.5" fill="#0a0a0a">RL</text>
    </svg>
  );
}

/** Logo plus the "ReviewLens" wordmark in the poster-style display face. */
export function Brand({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5", className)}>
      <Logo size={size} />
      <span className="font-brand leading-none tracking-[0.06em] text-ink" style={{ fontSize: size * 0.82 }}>
        Review<span className="text-accent-text">Lens</span>
      </span>
    </span>
  );
}
