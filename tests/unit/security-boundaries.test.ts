import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const files = sourceFiles("src").map((path) => ({
  path: path.replaceAll("\\", "/"),
  text: readFileSync(path, "utf8"),
}));

const isClientComponent = (text: string) =>
  /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/.*\n\s*)*["']use client["']/.test(text);

const FORBIDDEN_IN_CLIENT = [
  "@/lib/supabase/admin",
  "@/lib/supabase/server",
  "@/lib/env/server",
  "next/headers",
  "server-only",
];

describe("security boundaries", () => {
  it("no Client Component imports server-only or admin modules", () => {
    const offenders = files
      .filter((f) => isClientComponent(f.text))
      .filter((f) => FORBIDDEN_IN_CLIENT.some((m) => f.text.includes(m)))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });

  it("the browser Supabase client does not touch server modules", () => {
    const client = files.find((f) => f.path.endsWith("lib/supabase/client.ts"));
    expect(client).toBeDefined();
    for (const forbidden of FORBIDDEN_IN_CLIENT) {
      expect(client!.text.includes(forbidden)).toBe(false);
    }
    expect(client!.text).not.toMatch(/SERVICE_ROLE/);
  });

  it("server-side Supabase modules are marked server-only", () => {
    for (const name of ["lib/supabase/admin.ts", "lib/supabase/server.ts", "lib/env/server.ts"]) {
      const file = files.find((f) => f.path.endsWith(name));
      expect(file, name).toBeDefined();
      expect(file!.text).toContain('import "server-only"');
    }
  });

  it("no source file reads the service-role key outside env/server.ts", () => {
    const offenders = files
      .filter((f) => !f.path.endsWith("lib/env/server.ts") && !f.path.endsWith("lib/env/schema.ts"))
      .filter((f) => /process\.env\.SUPABASE_SERVICE_ROLE_KEY/.test(f.text))
      .map((f) => f.path);
    expect(offenders).toEqual([]);
  });
});
