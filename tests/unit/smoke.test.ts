import { describe, expect, it } from "vitest";
import { PROJECT_NAME } from "@/lib/smoke";

// Smoke test: only proves the unit-test runner, jsdom and the "@" alias work.
// Real business-rule tests are added together with each feature.
describe("unit test environment", () => {
  it("runs in a DOM environment", () => {
    document.body.innerHTML = '<main aria-label="Nova"></main>';
    expect(document.querySelector("main")).toBeInTheDocument();
  });

  it("resolves the @ alias to src", () => {
    expect(PROJECT_NAME).toBe("Nova");
  });
});
