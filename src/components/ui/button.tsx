"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { StatusIcon } from "./icons";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  iconLeft?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-bridge)] text-[var(--ink-inverse)] border border-transparent font-bold hover:bg-[var(--accent-bridge-hover)] active:bg-[var(--accent-bridge-active)]",
  secondary:
    "bg-[var(--surface-panel)] text-[var(--ink-primary)] border border-[var(--border-default)] font-semibold hover:bg-[var(--surface-raised)] hover:border-[var(--border-strong)] active:bg-[var(--surface-input)]",
  ghost:
    "bg-transparent text-[var(--ink-secondary)] border border-transparent font-medium hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)] active:bg-[var(--surface-panel)]",
  danger:
    "bg-[var(--status-error-bg)] text-[var(--status-error-ink)] border border-[var(--status-error-border)] font-semibold hover:bg-[#3f1123] active:bg-[#240a14]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[12px] gap-1.5 rounded-[var(--radius-sm)]",
  md: "h-10 px-4 text-[13px] gap-2 rounded-[var(--radius-sm)]",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  iconLeft,
  fullWidth = false,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        "inline-flex items-center justify-center whitespace-nowrap select-none cursor-pointer",
        "transition-colors duration-150",
        "disabled:opacity-45 disabled:cursor-not-allowed",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? "w-full" : "",
        className,
      ].join(" ")}
      {...props}
    >
      {loading ? (
        <StatusIcon status="running" size={size === "sm" ? 13 : 14} />
      ) : (
        iconLeft
      )}
      <span>{children}</span>
    </button>
  );
}
