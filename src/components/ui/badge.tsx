import { PAL_ELEMENT_MAP, type PalElementId } from "@/design-system/tokens";
import { ElementIcon, StatusIcon } from "./icons";

export function ElementBadge({
  element,
  size = "sm",
  showEnglish = false,
}: {
  element: PalElementId;
  size?: "sm" | "md";
  showEnglish?: boolean;
}) {
  const meta = PAL_ELEMENT_MAP[element];
  const sizeClass =
    size === "sm"
      ? "h-5 px-1.5 text-[11px] gap-1"
      : "h-6 px-2 text-[12px] gap-1.5";

  return (
    <span
      className={`inline-flex items-center font-medium rounded-[var(--radius-xs)] border whitespace-nowrap ${sizeClass}`}
      style={{
        color: `var(${meta.fgVar})`,
        backgroundColor: `var(${meta.bgVar})`,
        borderColor: `var(${meta.borderVar})`,
      }}
    >
      <ElementIcon element={element} size={size === "sm" ? 12 : 13} />
      <span>{meta.labelKo}</span>
      {showEnglish ? (
        <span className="font-mono text-[11px] opacity-80">{meta.labelEn}</span>
      ) : null}
    </span>
  );
}

export type LampTone = "ok" | "running" | "warn" | "error";

const LAMP_STYLES: Record<
  LampTone,
  { bg: string; border: string; ink: string; dot: string }
> = {
  ok: {
    bg: "var(--status-ok-bg)",
    border: "var(--status-ok-border)",
    ink: "var(--status-ok-ink)",
    dot: "var(--status-ok)",
  },
  running: {
    bg: "var(--status-running-bg)",
    border: "var(--status-running-border)",
    ink: "var(--status-running-ink)",
    dot: "var(--status-running)",
  },
  warn: {
    bg: "var(--status-warn-bg)",
    border: "var(--status-warn-border)",
    ink: "var(--status-warn-ink)",
    dot: "var(--status-warn)",
  },
  error: {
    bg: "var(--status-error-bg)",
    border: "var(--status-error-border)",
    ink: "var(--status-error-ink)",
    dot: "var(--status-error)",
  },
};

export function StatusLamp({
  status,
  label,
  metric,
  withIcon = false,
}: {
  status: LampTone;
  label: string;
  metric?: string;
  withIcon?: boolean;
}) {
  const style = LAMP_STYLES[status];

  return (
    <span
      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--radius-xs)] border text-[12px] font-medium whitespace-nowrap"
      style={{
        backgroundColor: style.bg,
        borderColor: style.border,
        color: style.ink,
      }}
    >
      {withIcon ? (
        <StatusIcon status={status} size={13} />
      ) : (
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 ${status === "running" ? "animate-status-pulse" : ""}`}
          style={{ backgroundColor: style.dot }}
        />
      )}
      <span>{label}</span>
      {metric ? (
        <span className="font-mono tabular-nums text-[11px] opacity-90">
          {metric}
        </span>
      ) : null}
    </span>
  );
}

export function MetricChip({
  label,
  value,
  tone = "neutral",
}: {
  label?: string;
  value: string;
  tone?: "neutral" | "bridge" | "signal" | "error";
}) {
  const toneClasses = {
    neutral:
      "bg-[var(--surface-input)] border-[var(--border-subtle)] text-[var(--ink-secondary)]",
    bridge:
      "bg-[var(--accent-bridge-tint)] border-[var(--accent-bridge)] text-[var(--accent-bridge-hover)] font-bold",
    signal:
      "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--accent-signal-hover)] font-semibold",
    error:
      "bg-[var(--status-error-bg)] border-[var(--status-error-border)] text-[var(--status-error-ink)] font-semibold",
  }[tone];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[var(--radius-xs)] border text-[11px] font-mono tabular-nums whitespace-nowrap ${toneClasses}`}
    >
      {label ? <span className="font-sans text-[var(--ink-muted)]">{label}</span> : null}
      <span>{value}</span>
    </span>
  );
}
