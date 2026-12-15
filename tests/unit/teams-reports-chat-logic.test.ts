import { describe, expect, it } from "vitest";
import { bodySchema } from "@/features/comments/schemas";
import { messageForDbError } from "@/features/projects/errors";
import { projectSchema } from "@/features/projects/schemas";
import {
  REPORT_REASONS,
  REPORT_REASON_LABEL,
  REPORT_TARGETS,
  REPORT_TARGET_LABEL,
  RESOLVE_ACTIONS,
  RESOLVE_ACTION_LABEL,
  actionsFor,
  reportSchema,
  resolveSchema,
} from "@/features/reports/schemas";
import { createTeamSchema, inviteSchema } from "@/features/teams/schemas";

describe("team schemas (D-44, D-45)", () => {
  it("requires a team name of 3 to 60 characters", () => {
    expect(createTeamSchema.safeParse({ name: "ab" }).success).toBe(false);
    expect(createTeamSchema.safeParse({ name: "a".repeat(61) }).success).toBe(false);
    expect(createTeamSchema.parse({ name: "  Equipe Alfa  " }).name).toBe("Equipe Alfa");
  });
  it("normalises and validates the invite e-mail", () => {
    expect(inviteSchema.parse({ email: "  Pessoa@Example.COM " }).email).toBe("pessoa@example.com");
    expect(inviteSchema.safeParse({ email: "nao-e-email" }).success).toBe(false);
  });
});

describe("project modality (D-46)", () => {
  const base = {
    title: "Plataforma para equipes",
    description: "Precisamos de uma equipe para construir uma plataforma completa.",
    min: "1500",
    max: "3000",
    paymentNote: "",
    slots: "1",
    deadline: "",
    difficulty: "",
  };
  it("accepts individual or team, or nothing, and rejects anything else", () => {
    expect(projectSchema.safeParse({ ...base, modality: "team" }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, modality: "individual" }).success).toBe(true);
    expect(projectSchema.safeParse(base).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, modality: "group" }).success).toBe(false);
  });
});

describe("report schemas (D-49, D-51)", () => {
  it("needs a known reason; details are optional and trimmed", () => {
    expect(reportSchema.safeParse({ reason: "nope", details: "" }).success).toBe(false);
    expect(reportSchema.parse({ reason: "spam", details: "   " }).details).toBeNull();
    expect(reportSchema.safeParse({ reason: "fraud", details: "a".repeat(1001) }).success).toBe(false);
  });
  it("every reason, target and staff action has a Portuguese label", () => {
    for (const reason of REPORT_REASONS) expect(REPORT_REASON_LABEL[reason]).toBeTruthy();
    for (const target of REPORT_TARGETS) expect(REPORT_TARGET_LABEL[target]).toBeTruthy();
    for (const action of RESOLVE_ACTIONS) expect(RESOLVE_ACTION_LABEL[action]).toBeTruthy();
  });
  it("staff always need a note of at least 10 characters", () => {
    expect(resolveSchema.safeParse({ action: "dismiss", note: "curto" }).success).toBe(false);
    expect(resolveSchema.safeParse({ action: "resolve", note: "Decisão registrada." }).success).toBe(true);
    expect(resolveSchema.safeParse({ action: "delete_everything", note: "Decisão registrada." }).success).toBe(false);
  });
  it("offers content actions only where they apply", () => {
    expect(actionsFor("comment")).toContain("hide_comment");
    expect(actionsFor("comment")).not.toContain("takedown_project");
    expect(actionsFor("project")).toContain("takedown_project");
    expect(actionsFor("message")).toEqual(["dismiss", "resolve"]);
    expect(actionsFor("profile")).toEqual(["dismiss", "resolve"]);
  });
});

describe("bodySchema (comments and chat)", () => {
  it("trims and enforces the limit", () => {
    expect(bodySchema(10).safeParse("   ").success).toBe(false);
    expect(bodySchema(10).parse("  oi  ")).toBe("oi");
    expect(bodySchema(10).safeParse("a".repeat(11)).success).toBe(false);
  });
});

describe("messageForDbError for phases 4 to 6", () => {
  it.each([
    ["team_full", /máximo/],
    ["cannot_remove_leader", /liderança/],
    ["wrong_modality", /individual ou de equipe/],
    ["rate_limited", /muitas ações/],
    ["already_reported", /denúncia aberta/],
    ["conversation_closed", /encerrada/],
    ["team_not_found", /Não encontramos/],
    ["conversation_not_found", /Não encontramos/],
    ["target_not_found", /Não encontramos/],
    ["transfer_not_found", /Não encontramos/],
    ["invalid_target", /integrantes atuais/],
    ["target_not_in_contracts", /contratações ativas/],
  ])("maps %s to a safe message", (code, pattern) => {
    expect(messageForDbError({ message: code })).toMatch(pattern);
  });
  it("maps the Postgres 54000 code to the rate-limit message", () => {
    expect(messageForDbError({ message: "something", code: "54000" })).toMatch(/muitas ações/);
  });
});
