import { describe, expect, it } from "vitest";
import { messageForDbError } from "@/features/projects/errors";
import { MAX_PROFILE_SKILLS, MAX_PROJECT_SKILLS } from "@/features/skills/constants";
import { profileSkillsSchema, projectSkillsSchema } from "@/features/skills/schemas";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("profileSkillsSchema", () => {
  it("accepts an empty set (clearing the tags)", () => {
    expect(profileSkillsSchema.safeParse({ skillIds: [] }).success).toBe(true);
  });

  it("accepts up to the limit and refuses one more (D-76)", () => {
    const ok = Array.from({ length: MAX_PROFILE_SKILLS }, (_, i) => id(i + 1));
    expect(MAX_PROFILE_SKILLS).toBe(15);
    expect(profileSkillsSchema.safeParse({ skillIds: ok }).success).toBe(true);
    const tooMany = profileSkillsSchema.safeParse({ skillIds: [...ok, id(99)] });
    expect(tooMany.success).toBe(false);
    expect(tooMany.error?.issues[0].message).toBe("Escolha no máximo 15 habilidades.");
  });

  it("refuses ids that are not UUIDs", () => {
    expect(profileSkillsSchema.safeParse({ skillIds: ["react"] }).success).toBe(false);
    expect(profileSkillsSchema.safeParse({ skillIds: ["' or 1=1 --"] }).success).toBe(false);
  });

  it("refuses repeated ids", () => {
    const result = profileSkillsSchema.safeParse({ skillIds: [id(1), id(1)] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["skillIds"]);
  });

  it("refuses a missing list", () => {
    expect(profileSkillsSchema.safeParse({}).success).toBe(false);
  });
});

describe("projectSkillsSchema (D-108)", () => {
  it("accepts an empty set and up to the limit, refuses one more", () => {
    expect(projectSkillsSchema.safeParse({ skillIds: [] }).success).toBe(true);
    const ok = Array.from({ length: MAX_PROJECT_SKILLS }, (_, i) => id(i + 1));
    expect(MAX_PROJECT_SKILLS).toBe(10);
    expect(projectSkillsSchema.safeParse({ skillIds: ok }).success).toBe(true);
    const tooMany = projectSkillsSchema.safeParse({ skillIds: [...ok, id(99)] });
    expect(tooMany.success).toBe(false);
    expect(tooMany.error?.issues[0].message).toBe("Escolha no máximo 10 tecnologias.");
  });

  it("refuses ids that are not UUIDs and repeated ids", () => {
    expect(projectSkillsSchema.safeParse({ skillIds: ["react"] }).success).toBe(false);
    const result = projectSkillsSchema.safeParse({ skillIds: [id(1), id(1)] });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["skillIds"]);
  });
});

describe("messageForDbError for tags", () => {
  it("explains the limit and an unknown skill without exposing the raw error", () => {
    expect(messageForDbError({ message: "too_many_skills", code: "23514" })).toBe(
      "Você pode escolher no máximo 15 habilidades.",
    );
    expect(messageForDbError({ message: "invalid_skills", code: "23514" })).toContain("não existe mais");
  });

  it("distinguishes the project tag limit (D-108) from the profile one", () => {
    expect(messageForDbError({ message: "too_many_project_skills", code: "23514" })).toBe(
      "Você pode escolher no máximo 10 tecnologias.",
    );
  });
});
