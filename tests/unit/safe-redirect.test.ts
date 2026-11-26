import { describe, expect, it } from "vitest";
import { safeNext } from "@/features/identity/safe-redirect";

describe("safeNext (open-redirect protection)", () => {
  it.each([
    ["/perfil", "/perfil"],
    ["/desenvolvedores/abc", "/desenvolvedores/abc"],
    ["/entrar?next=%2Fperfil", "/entrar?next=%2Fperfil"],
    ["/perfil#topo", "/perfil#topo"],
  ])("keeps the same-site path %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });

  it.each([
    "https://evil.example",
    "http://evil.example/perfil",
    "//evil.example",
    "///evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "perfil",
    "",
    "/perfil\r\nSet-Cookie: x=1",
    "/perfil\u0000",
    "/\t/evil.example",
  ])("falls back for the unsafe value %j", (input) => {
    expect(safeNext(input)).toBe("/perfil");
  });

  it("falls back for non-string values", () => {
    expect(safeNext(undefined)).toBe("/perfil");
    expect(safeNext(null)).toBe("/perfil");
    expect(safeNext(["/perfil"])).toBe("/perfil");
    expect(safeNext(42)).toBe("/perfil");
  });

  it("uses the provided fallback", () => {
    expect(safeNext("//evil.example", "/")).toBe("/");
  });
});
