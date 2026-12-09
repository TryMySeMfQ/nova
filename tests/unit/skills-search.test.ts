import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("server-only", () => ({}));

import { searchDevelopers } from "@/features/skills/server/search";

const row = (n: number, total: number | string) => ({
  id: `id-${n}`,
  display_name: `Pessoa ${n}`,
  bio: null,
  created_at: "2026-01-01T00:00:00Z",
  skills: [{ slug: "react", name: "React", category: "Front-end" }],
  total_count: total,
});

beforeEach(() => vi.clearAllMocks());

describe("searchDevelopers", () => {
  it("calls the database function with the tags and the page window", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    await searchDevelopers({ slugs: ["react", "nodejs"], page: 3 });
    expect(rpc).toHaveBeenCalledWith("search_developers", {
      p_skill_slugs: ["react", "nodejs"],
      p_limit: 24,
      p_offset: 48,
    });
  });

  it("returns the rows without the helper column and reads the total from them", async () => {
    rpc.mockResolvedValue({ data: [row(1, "57"), row(2, "57")], error: null });
    const result = await searchDevelopers({ slugs: [], page: 1 });
    expect(result?.total).toBe(57); // bigint arrives as a string
    expect(result?.items).toHaveLength(2);
    expect(result?.items[0]).not.toHaveProperty("total_count");
    expect(result?.items[0]).toMatchObject({ id: "id-1", display_name: "Pessoa 1" });
  });

  it("returns an empty result for no rows", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect(await searchDevelopers({ slugs: ["react"], page: 1 })).toEqual({ items: [], total: 0 });
  });

  it("returns null when the search fails (so the page shows an error, not an empty list)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "function not found", code: "PGRST202" } });
    expect(await searchDevelopers({ slugs: [], page: 1 })).toBeNull();
  });

  it("returns null for an unexpected response shape", async () => {
    rpc.mockResolvedValue({ data: { not: "an array" }, error: null });
    expect(await searchDevelopers({ slugs: [], page: 1 })).toBeNull();
  });
});
