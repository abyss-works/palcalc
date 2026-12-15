"use client";

import { useEffect, useId, useRef, type KeyboardEventHandler } from "react";
import { CloseIcon, SearchIcon } from "./icons";

export interface SearchInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  hideLabel?: boolean;
  autoFocus?: boolean;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}

export function SearchInput({
  label,
  value,
  onChange,
  placeholder = "팰 이름 또는 도감번호 검색 (#100, 아누비스)",
  error,
  hint,
  disabled = false,
  hideLabel = false,
  autoFocus = false,
  onKeyDown,
}: SearchInputProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className={
          hideLabel
            ? "sr-only"
            : "text-[12px] font-semibold text-[var(--ink-secondary)]"
        }
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 text-[var(--ink-muted)]">
          <SearchIcon size={14} />
        </span>
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={[
            "w-full h-9 pl-9 pr-8 rounded-[var(--radius-sm)] text-[13px]",
            "bg-[var(--surface-input)] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]",
            "border transition-colors duration-150",
            error
              ? "border-[var(--status-error)] focus-visible:outline-[var(--status-error)]"
              : "border-[var(--border-default)] hover:border-[var(--border-strong)]",
            "disabled:opacity-50 disabled:cursor-not-allowed",
          ].join(" ")}
        />
        {value && !disabled ? (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="검색어 지우기"
            className="absolute right-2 p-1 rounded-[var(--radius-xs)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
          >
            <CloseIcon size={13} />
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-[12px] text-[var(--status-error-ink)]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-[12px] text-[var(--ink-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  disabled = false,
}: {
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="grid gap-1 p-1 rounded-[var(--radius-sm)] bg-[var(--surface-input)] border border-[var(--border-subtle)]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={[
              "h-7 px-2 rounded-[var(--radius-xs)] text-[12px] font-mono tabular-nums transition-colors duration-150 cursor-pointer",
              "disabled:opacity-45 disabled:cursor-not-allowed",
              active
                ? "bg-[var(--accent-signal-tint)] text-[var(--ink-primary)] border border-[var(--accent-signal)] font-semibold"
                : "bg-transparent text-[var(--ink-secondary)] border border-transparent hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)]",
            ].join(" ")}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function FilterChip({
  label,
  active = false,
  onClick,
  onRemove,
  disabled = false,
}: {
  label: string;
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  disabled?: boolean;
}) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1 h-7 rounded-[var(--radius-pill)] border text-[12px] transition-colors duration-150",
        active
          ? "bg-[var(--accent-signal-tint)] border-[var(--accent-signal)] text-[var(--ink-primary)] font-semibold"
          : "bg-[var(--surface-input)] border-[var(--border-default)] text-[var(--ink-secondary)]",
        disabled ? "opacity-45" : "",
      ].join(" ")}
    >
      <button
        type="button"
        disabled={disabled || !onClick}
        onClick={onClick}
        className={[
          "h-full pl-2.5",
          onRemove ? "pr-1" : "pr-2.5",
          onClick && !disabled ? "cursor-pointer hover:text-[var(--ink-primary)]" : "cursor-default",
        ].join(" ")}
      >
        {label}
      </button>
      {onRemove ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onRemove}
          aria-label={`${label} 필터 제거`}
          className="h-5 w-5 mr-1 inline-flex items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--ink-primary)] cursor-pointer disabled:cursor-not-allowed"
        >
          <CloseIcon size={11} />
        </button>
      ) : null}
    </span>
  );
}
