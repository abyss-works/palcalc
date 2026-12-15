import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACCENT_TOKENS,
  DIAGNOSTIC_STATUSES,
  PAL_ELEMENTS,
  PAL_ELEMENT_MAP,
  SURFACE_TOKENS,
  UNREACHABLE_REASONS,
} from "@/design-system/tokens";

const tokensCssPath = path.resolve(process.cwd(), "src/app/tokens.css");
const tokensCss = fs.readFileSync(tokensCssPath, "utf8");

describe("Paldeck Nocturne Atlas design tokens contract", () => {
  it("defines all 9 Palworld elements with Korean/English labels and matching CSS custom properties", () => {
    expect(PAL_ELEMENTS).toHaveLength(9);

    for (const el of PAL_ELEMENTS) {
      expect(el.labelKo.trim().length).toBeGreaterThan(0);
      expect(el.labelEn.trim().length).toBeGreaterThan(0);
      expect(PAL_ELEMENT_MAP[el.id]).toEqual(el);

      expect(tokensCss).toContain(`${el.fgVar}:`);
      expect(tokensCss).toContain(`${el.bgVar}:`);
      expect(tokensCss).toContain(`${el.borderVar}:`);
    }
  });

  it("declares every surface, accent, and diagnostic status CSS variable in src/app/tokens.css", () => {
    for (const token of [...SURFACE_TOKENS, ...ACCENT_TOKENS]) {
      expect(tokensCss).toContain(`${token.cssVar}:`);
    }

    for (const status of DIAGNOSTIC_STATUSES) {
      expect(status.labelKo.trim().length).toBeGreaterThan(0);
      expect(tokensCss).toContain(`${status.cssVars.solid}:`);
      expect(tokensCss).toContain(`${status.cssVars.bg}:`);
      expect(tokensCss).toContain(`${status.cssVars.ink}:`);
      expect(tokensCss).toContain(`${status.cssVars.border}:`);
    }
  });

  it("provides user-facing labels and recovery hints for every unreachable reason code", () => {
    const codes = ["SELF_BREED_ONLY", "FILTERED_OUT", "DEPTH_EXCEEDED"] as const;
    for (const code of codes) {
      const meta = UNREACHABLE_REASONS[code];
      expect(meta.code).toBe(code);
      expect(meta.labelKo.trim().length).toBeGreaterThan(0);
      expect(meta.summaryKo.trim().length).toBeGreaterThan(0);
      expect(meta.recoveryHintKo.trim().length).toBeGreaterThan(0);
    }
  });
});
