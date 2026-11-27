import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";
import { inputClassName } from "@/components/ui/input";

describe("redesigned base components", () => {
  it("uses the 8px-radius button scale", () => {
    const defaultButton = buttonVariants({ size: "default" });
    const smallButton = buttonVariants({ size: "sm" });
    expect(defaultButton).toContain("rounded-lg");
    expect(defaultButton).toContain("h-9");
    expect(defaultButton).toContain("text-[13px]");
    expect(defaultButton).toContain("focus-visible:ring-2");
    expect(smallButton).toContain("rounded-lg");
    expect(smallButton).toContain("h-8");
  });

  it("uses the 8px-radius input with a 2px focus ring", () => {
    expect(inputClassName).toContain("rounded-lg");
    expect(inputClassName).toContain("h-9");
    expect(inputClassName).toContain("text-[13px]");
    expect(inputClassName).toContain("focus-visible:ring-2");
  });
});
