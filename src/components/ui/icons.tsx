import type { SVGProps } from "react";
import type { PalElementId } from "@/design-system/tokens";

type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
};

export function PalSphereMark({ size = 22, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="9.5" stroke="#38BDF8" strokeWidth="1.75" fill="#0D1422" />
      <path d="M2.8 12A9.2 9.2 0 0 1 21.2 12" fill="#102A3E" />
      <line x1="2.7" y1="12" x2="9" y2="12" stroke="#38BDF8" strokeWidth="1.75" />
      <line x1="15" y1="12" x2="21.3" y2="12" stroke="#38BDF8" strokeWidth="1.75" />
      <circle cx="12" cy="12" r="3" fill="#F59E0B" stroke="#0B101C" strokeWidth="1.5" />
    </svg>
  );
}

export function ElementIcon({
  element,
  size = 14,
  className,
  ...props
}: IconProps & { element: PalElementId }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className,
    ...props,
  };

  switch (element) {
    case "fire":
      return (
        <svg {...common}>
          <path d="M8.5 2C9.5 4.8 12 6 12 9.2a4 4 0 1 1-8 0c0-2 1.2-3.4 2.4-4.7.1 1.3.8 2 1.7 2.2C7.8 5 7.9 3.4 8.5 2Z" />
        </svg>
      );
    case "water":
      return (
        <svg {...common}>
          <path d="M8 2.2C6 5.1 4 7.3 4 9.7a4 4 0 0 0 8 0c0-2.4-2-4.6-4-7.5Z" />
          <path d="M6.4 10.2a1.7 1.7 0 0 0 1.6 1.5" />
        </svg>
      );
    case "grass":
      return (
        <svg {...common}>
          <path d="M13 3C7.8 3 4 5.9 4 11c0 .7.1 1.4.3 2 5.1 0 8.7-3.4 8.7-10Z" />
          <path d="M4.5 12.5 9.8 7.2" />
        </svg>
      );
    case "electric":
      return (
        <svg {...common}>
          <path d="M9.2 1.8 4.2 8.7h3.7l-1.1 5.5 5-6.9H8.1l1.1-5.5Z" />
        </svg>
      );
    case "ice":
      return (
        <svg {...common}>
          <path d="M8 2v12M2.8 5l10.4 6M13.2 5 2.8 11" />
          <circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "ground":
      return (
        <svg {...common}>
          <path d="M2.2 12.2 6.5 4.8l2.7 4.4 1.6-2.4 3 5.4H2.2Z" />
        </svg>
      );
    case "dark":
      return (
        <svg {...common}>
          <path d="M11.8 9.8A4.8 4.8 0 0 1 6.2 4.2a5 5 0 1 0 5.6 5.6Z" />
        </svg>
      );
    case "dragon":
      return (
        <svg {...common}>
          <path d="M3 11.5 6 4l2.5 3.5L12 3l1 8.5-5 2-5-2Z" />
        </svg>
      );
    case "neutral":
    default:
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="4.6" />
          <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function StatusIcon({
  status,
  size = 14,
  className,
  ...props
}: IconProps & { status: "ok" | "running" | "warn" | "error" }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className,
    ...props,
  };

  switch (status) {
    case "ok":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6" />
          <path d="m5.5 8.2 1.7 1.7 3.4-3.6" />
        </svg>
      );
    case "running":
      return (
        <svg {...common} className={`animate-spin-crisp ${className ?? ""}`}>
          <path d="M8 2.2a5.8 5.8 0 1 1-4.9 2.7" />
        </svg>
      );
    case "warn":
      return (
        <svg {...common}>
          <path d="M8 2.4 14 13H2L8 2.4Z" />
          <path d="M8 6.4v3.1" />
          <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case "error":
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6" />
          <path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4" />
        </svg>
      );
  }
}

export function BridgeIcon({ size = 14, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="3.2" cy="8" r="1.7" />
      <circle cx="8.2" cy="8" r="1.9" />
      <circle cx="13" cy="4.2" r="1.5" />
      <circle cx="13" cy="11.8" r="1.5" />
      <path d="M4.9 8h1.4M9.9 7.1l1.8-1.9M9.9 8.9l1.8 1.9" />
    </svg>
  );
}

export function SearchIcon({ size = 15, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="7.2" cy="7.2" r="4.7" />
      <path d="m10.7 10.7 3 3" />
    </svg>
  );
}

export function CloseIcon({ size = 14, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="m4.2 4.2 7.6 7.6M11.8 4.2l-7.6 7.6" />
    </svg>
  );
}

export function RefreshIcon({ size = 14, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M13.2 8a5.2 5.2 0 1 1-1.4-3.6" />
      <path d="M13.4 2.8v2.9h-2.9" />
    </svg>
  );
}

export function ChevronIcon({
  size = 14,
  direction = "down",
  className,
  ...props
}: IconProps & { direction?: "down" | "up" | "right" }) {
  const rot =
    direction === "up"
      ? "rotate-180"
      : direction === "right"
        ? "-rotate-90"
        : "";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`transition-transform duration-150 ${rot} ${className ?? ""}`}
      {...props}
    >
      <path d="m4.2 6.2 3.8 3.8 3.8-3.8" />
    </svg>
  );
}

export function SlidersIcon({ size = 14, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
      <circle cx="5.5" cy="4.5" r="1.4" fill="var(--surface-panel)" />
      <circle cx="10.5" cy="8" r="1.4" fill="var(--surface-panel)" />
      <circle cx="6.5" cy="11.5" r="1.4" fill="var(--surface-panel)" />
    </svg>
  );
}
