import { describe, expect, it } from "vitest";
import { totp } from "../support/totp";

// RFC 6238, appendix B: secret "12345678901234567890" (ASCII), SHA-1, 8 digits.
// The 6-digit code is the last six digits of the 8-digit reference value.
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // base32 of the ASCII secret above

describe("totp helper matches the RFC 6238 test vectors", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
  ])("at t=%i the code is %s", (seconds, expected) => {
    expect(totp(SECRET, seconds * 1000)).toBe(expected);
  });

  it("always returns 6 digits", () => {
    expect(totp(SECRET, 0)).toMatch(/^\d{6}$/);
  });
});
