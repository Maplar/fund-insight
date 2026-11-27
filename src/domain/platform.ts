import type { Platform, PlatformKind } from "./types";

export const PLATFORM_KIND_LABELS: Record<PlatformKind, string> = {
  direct: "直销",
  agency: "代销",
};

export function platformKindOf(
  platform: Platform,
  overrides?: Partial<Record<Platform, PlatformKind>>,
): PlatformKind | null {
  return overrides?.[platform] ?? null;
}
