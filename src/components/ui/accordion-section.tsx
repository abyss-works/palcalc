"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronIcon } from "./icons";

export interface AccordionSectionProps {
  title: string;
  countText?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  defaultOpen?: boolean;
  children: ReactNode;
}

export function AccordionSection({
  title,
  countText,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  defaultOpen = true,
  children,
}: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-left py-0.5 text-[13px] font-bold text-[var(--ink-primary)] hover:text-[var(--accent-signal-hover)] transition-colors duration-150 cursor-pointer"
        >
          <ChevronIcon
            size={14}
            direction={open ? "down" : "right"}
            className="text-[var(--ink-muted)]"
          />
          <span>{title}</span>
          {countText ? (
            <span className="font-mono tabular-nums text-[12px] font-medium text-[var(--ink-muted)] ml-0.5">
              {countText}
            </span>
          ) : null}
        </button>

        {(secondaryActionLabel && onSecondaryAction) || (actionLabel && onAction) ? (
          <div className="flex items-center gap-1 shrink-0">
            {secondaryActionLabel && onSecondaryAction ? (
              <button
                type="button"
                onClick={onSecondaryAction}
                className="px-2 py-0.5 rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-input)] text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {secondaryActionLabel}
              </button>
            ) : null}
            {actionLabel && onAction ? (
              <button
                type="button"
                onClick={onAction}
                className="text-[12px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] px-1.5 py-0.5 rounded-[var(--radius-xs)] hover:bg-[var(--surface-raised)] transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                {actionLabel}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {open ? <div id={contentId}>{children}</div> : null}
    </section>
  );
}
