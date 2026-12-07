import type { ReactNode } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { NEG, POS, pct } from "../api";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        {eyebrow && <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-subtle">{eyebrow}</div>}
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        {description && <p className="mt-2 text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx("rounded-2xl border border-line bg-card shadow-[0_1px_2px_rgba(16,18,24,0.04)]", pad && "p-6", className)}>
      {children}
    </section>
  );
}

export function CardTitle({ title, subtitle, right, className }: {
  title: ReactNode; subtitle?: ReactNode; right?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("mb-5 flex items-start justify-between gap-4", className)}>
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-[13px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="flex flex-col justify-between">
      <div className="flex items-center justify-between text-[12.5px] font-medium text-muted">
        <span>{label}</span>
        {icon && <span className="text-subtle">{icon}</span>}
      </div>
      <div className="mt-3 text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-ink">{value}</div>
      {hint && <div className="mt-2 text-[12.5px] text-subtle">{hint}</div>}
    </Card>
  );
}

export function Button({ children, onClick, variant = "primary", disabled, type = "button", className, size = "md" }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "secondary" | "ghost"; disabled?: boolean;
  type?: "button" | "submit"; className?: string; size?: "sm" | "md";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        size === "md" ? "h-10 px-4 text-[14px]" : "h-8 px-3 text-[13px]",
        variant === "primary" && "bg-ink text-white hover:bg-ink-2 active:scale-[0.98]",
        variant === "secondary" && "border border-line bg-white text-ink hover:border-[#d6d8de] hover:bg-[#fafafb]",
        variant === "ghost" && "text-muted hover:bg-line-2 hover:text-ink",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = "md" }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: "sm" | "md";
}) {
  return (
    <div className="inline-flex rounded-lg bg-line-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "whitespace-nowrap rounded-md font-medium transition-all",
            size === "md" ? "px-3.5 py-1.5 text-[13px]" : "px-2.5 py-1 text-[12px]",
            value === o.value ? "bg-white text-ink shadow-[0_1px_2px_rgba(16,18,24,0.08)]" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Badge({ children, tone = "neutral", className }: {
  children: ReactNode; tone?: "neutral" | "pos" | "neg" | "dark" | "outline"; className?: string;
}) {
  return (
    <span className={cx(
      "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium",
      tone === "neutral" && "bg-line-2 text-ink-2",
      tone === "pos" && "bg-pos-soft text-[#1b5fae]",
      tone === "neg" && "bg-neg-soft text-[#b24a17]",
      tone === "dark" && "bg-ink text-white",
      tone === "outline" && "border border-line text-muted",
      className,
    )}>
      {children}
    </span>
  );
}

export function SentimentBadge({ label, className }: { label: "positive" | "negative" | number; className?: string }) {
  const pos = label === "positive" || label === 1;
  return (
    <Badge tone={pos ? "pos" : "neg"} className={className}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: pos ? POS : NEG }} />
      {pos ? "Positive" : "Negative"}
    </Badge>
  );
}

/** Horizontal two-sided bar showing P(positive). */
export function PolarityBar({ positive, height = 6 }: { positive: number; height?: number }) {
  return (
    <div className="flex w-full gap-[2px] overflow-hidden rounded-full" style={{ height }}>
      <div style={{ width: `${(1 - positive) * 100}%`, background: NEG }} className="rounded-l-full" />
      <div style={{ width: `${positive * 100}%`, background: POS }} className="rounded-r-full" />
    </div>
  );
}

export function Meter({ value, color = "#111318", height = 6, track = "#eef0f3" }: {
  value: number; color?: string; height?: number; track?: string;
}) {
  return (
    <div className="w-full overflow-hidden rounded-full" style={{ height, background: track }}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} />
    </div>
  );
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cx(
        "w-full resize-none rounded-xl border border-line bg-white px-4 py-3 text-[14.5px] leading-relaxed text-ink placeholder:text-subtle",
        "outline-none transition focus:border-[#c9ccd4] focus:ring-4 focus:ring-[#eef0f4]",
        props.className,
      )}
    />
  );
}

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        "h-10 w-full rounded-lg border border-line bg-white px-3.5 text-[14px] text-ink placeholder:text-subtle",
        "outline-none transition focus:border-[#c9ccd4] focus:ring-4 focus:ring-[#eef0f4]",
        props.className,
      )}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} />;
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-4 w-4 animate-spin", className)} />;
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[#f3d3c2] bg-[#fff8f4] px-4 py-3 text-[13.5px] text-[#8a3a12]">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Empty({ icon, title, text }: { icon?: ReactNode; title: string; text?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="mb-3 text-subtle">{icon}</div>}
      <div className="text-[14px] font-medium text-ink">{title}</div>
      {text && <div className="mt-1 max-w-sm text-[13px] text-muted">{text}</div>}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-mono text-[11px] text-muted shadow-[0_1px_0_#e7e8ec]">{children}</kbd>;
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[12.5px] text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: i.color }} />
          {i.label}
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
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-[12.5px] shadow-[0_8px_24px_rgba(16,18,24,0.08)]">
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

export function ConfidenceRow({ positive }: { positive: number }) {
  const isPos = positive >= 0.5;
  return (
    <div className="flex items-center gap-3">
      <div className="w-28"><PolarityBar positive={positive} /></div>
      <span className="w-12 text-right text-[12.5px] tabular-nums text-muted">{pct(isPos ? positive : 1 - positive, 0)}</span>
    </div>
  );
}

export function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-subtle">{title}</div>
      {children}
    </div>
  );
}
