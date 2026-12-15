"use client";

import { useState } from "react";
import { PAL_ELEMENT_MAP, type PalElementId } from "@/design-system/tokens";
import { ElementIcon } from "./icons";

export type PalAvatarSize = "sm" | "md" | "lg";

const SIZE_MAP: Record<PalAvatarSize, { box: string; icon: number; px: number }> = {
  sm: { box: "w-6 h-6", icon: 13, px: 24 },
  md: { box: "w-8 h-8", icon: 16, px: 32 },
  lg: { box: "w-10 h-10", icon: 19, px: 40 },
};

export interface PalAvatarProps {
  nameKo: string;
  elements: readonly PalElementId[];
  iconUrl?: string;
  size?: PalAvatarSize;
}

export function PalAvatar({
  nameKo,
  elements,
  iconUrl,
  size = "md",
}: PalAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const dims = SIZE_MAP[size];
  const primaryEl = elements[0] ?? "neutral";
  const secondaryEl = elements[1];
  const primaryMeta = PAL_ELEMENT_MAP[primaryEl];
  const secondaryMeta = secondaryEl ? PAL_ELEMENT_MAP[secondaryEl] : null;

  if (iconUrl && !imgFailed) {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 ${dims.box}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={iconUrl}
          alt={nameKo}
          width={dims.px}
          height={dims.px}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain select-none"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${dims.box}`}
      style={{
        color: `var(${primaryMeta.fgVar})`,
        backgroundColor: `var(${primaryMeta.bgVar})`,
      }}
    >
      <ElementIcon element={primaryEl} size={dims.icon} />
      {secondaryMeta ? (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--surface-rail)]"
          style={{ backgroundColor: `var(${secondaryMeta.fgVar})` }}
        />
      ) : null}
    </span>
  );
}
