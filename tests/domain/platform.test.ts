import { describe, expect, it } from "vitest";
import { PLATFORM_KIND_LABELS, platformKindOf } from "@/src/domain/platform";

describe("platform kinds", () => {
  it("stays unspecified until the user assigns a type", () => {
    expect(platformKindOf("招商银行")).toBeNull();
    expect(platformKindOf("摩根资产管理")).toBeNull();
    expect(platformKindOf("手动")).toBeNull();
  });

  it("uses the user-assigned type per platform", () => {
    const overrides = { 招商银行: "agency", 摩根资产管理: "direct" } as const;
    expect(platformKindOf("招商银行", overrides)).toBe("agency");
    expect(platformKindOf("摩根资产管理", overrides)).toBe("direct");
    expect(platformKindOf("支付宝", overrides)).toBeNull();
    expect(PLATFORM_KIND_LABELS.agency).toBe("代销");
    expect(PLATFORM_KIND_LABELS.direct).toBe("直销");
  });
});
