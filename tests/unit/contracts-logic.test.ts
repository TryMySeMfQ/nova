import { describe, expect, it } from "vitest";
import { cancelContractSchema } from "@/features/contracts/schemas";
import { CONTRACT_STATUS_LABEL } from "@/features/contracts/status";
import { messageForDbError } from "@/features/projects/errors";
import {
  ACTIVE_PROPOSAL,
  PROJECT_STATUS_LABEL,
  PROPOSAL_STATUS_LABEL,
  REVIEWABLE_PROPOSAL,
  type ProjectStatus,
  type ProposalStatus,
} from "@/features/projects/status";

describe("cancelContractSchema (D-40)", () => {
  it("requires a reason of at least 10 characters", () => {
    expect(cancelContractSchema.safeParse({ reason: "curto" }).success).toBe(false);
    expect(cancelContractSchema.safeParse({ reason: "         " }).success).toBe(false);
    expect(cancelContractSchema.safeParse({ reason: "O escopo mudou por completo." }).success).toBe(true);
  });
  it("trims and limits the reason to 1000 characters", () => {
    expect(cancelContractSchema.parse({ reason: "  motivo suficiente  " }).reason).toBe("motivo suficiente");
    expect(cancelContractSchema.safeParse({ reason: "a".repeat(1001) }).success).toBe(false);
    expect(cancelContractSchema.safeParse({ reason: "a".repeat(1000) }).success).toBe(true);
  });
});

describe("status labels", () => {
  it("every project, proposal and contract status has a Portuguese label", () => {
    const projects: ProjectStatus[] = [
      "draft", "in_review", "published", "rejected", "closed", "cancelled", "in_progress", "completed",
    ];
    const proposals: ProposalStatus[] = ["pending", "shortlisted", "accepted", "rejected", "withdrawn"];
    for (const status of projects) expect(PROJECT_STATUS_LABEL[status]).toBeTruthy();
    for (const status of proposals) expect(PROPOSAL_STATUS_LABEL[status]).toBeTruthy();
    for (const status of ["active", "completed", "cancelled"] as const) expect(CONTRACT_STATUS_LABEL[status]).toBeTruthy();
  });
  it("only pending and shortlisted proposals can still be reviewed; accepted ones stay active (D-43)", () => {
    expect(REVIEWABLE_PROPOSAL).toEqual(["pending", "shortlisted"]);
    expect(ACTIVE_PROPOSAL).toEqual(["pending", "shortlisted", "accepted"]);
  });
});

describe("messageForDbError for contracting", () => {
  it.each([
    ["no_slots_left", /vagas/],
    ["project_has_contract", /contratação ativa/],
    ["contract_not_found", /Não encontramos/],
    ["reason_required", /motivo/],
    ["invalid_state", /estado atual/],
  ])("maps %s to a safe message", (code, pattern) => {
    expect(messageForDbError({ message: code })).toMatch(pattern);
  });
  it("reason_required wins over the generic check-violation message", () => {
    expect(messageForDbError({ message: "reason_required", code: "23514" })).toMatch(/motivo/);
  });
  it("never leaks the raw database message", () => {
    const message = messageForDbError({ message: 'relation "contracts" does not exist' });
    expect(message).not.toContain("contracts");
  });
});
