import { describe, expect, it } from "vitest";
import { messageForDbError } from "@/features/projects/errors";
import { centsToInput, formatRange, parseBrlToCents } from "@/features/projects/money";
import { grantStaffSchema, projectSchema, proposalSchema, reviewSchema } from "@/features/projects/schemas";

describe("parseBrlToCents", () => {
  it.each([
    ["1500", 150000],
    ["1500,50", 150050],
    ["1.500,50", 150050],
    ["R$ 1.500,50", 150050],
    ["1500.50", 150050],
    ["1.500", 150000],
    ["1.500.000", 150000000],
    ["0,01", 1],
    ["  300  ", 30000],
    ["10,5", 1050],
  ])("reads %j as %i cents", (input, cents) => {
    expect(parseBrlToCents(input)).toBe(cents);
  });

  it.each(["", "abc", "0", "0,00", "-5", "1,2,3", "1.500,5,0", "12abc", "1,500.00", "R$", "1e5", "99999999999999999999"])(
    "rejects %j",
    (input) => {
      expect(parseBrlToCents(input)).toBeNull();
    },
  );

  it("round-trips through the form field format", () => {
    expect(parseBrlToCents(centsToInput(123456))).toBe(123456);
  });
});

describe("formatRange", () => {
  it("shows a range, or a single value when min equals max", () => {
    expect(formatRange(150000, 300000)).toMatch(/1\.500,00.*a.*3\.000,00/);
    expect(formatRange(5000, 5000)).not.toContain(" a ");
  });
});

const goodProject = {
  title: "Aplicativo de estoque",
  description: "Preciso de um aplicativo web simples para controlar o estoque.",
  min: "1500",
  max: "3000,00",
  paymentNote: "",
  slots: "1",
  deadline: "",
  difficulty: "",
};

describe("projectSchema", () => {
  it("accepts a valid project and converts money to cents", () => {
    const parsed = projectSchema.parse(goodProject);
    expect(parsed).toMatchObject({ min: 150000, max: 300000, slots: 1, paymentNote: null });
  });
  it("requires every project to be paid (D-23): no zero or empty amounts", () => {
    expect(projectSchema.safeParse({ ...goodProject, min: "0", max: "0" }).success).toBe(false);
    expect(projectSchema.safeParse({ ...goodProject, min: "" }).success).toBe(false);
  });
  it("rejects a maximum below the minimum", () => {
    const result = projectSchema.safeParse({ ...goodProject, min: "5000", max: "1000" });
    expect(result.success).toBe(false);
  });
  it.each(["0", "11", "1.5", "abc", ""])("rejects %j slots", (slots) => {
    expect(projectSchema.safeParse({ ...goodProject, slots }).success).toBe(false);
  });
  it.each(["1", "10"])("accepts %s slots", (slots) => {
    expect(projectSchema.safeParse({ ...goodProject, slots }).success).toBe(true);
  });
  it("limits title, description and payment note", () => {
    expect(projectSchema.safeParse({ ...goodProject, title: "abc" }).success).toBe(false);
    expect(projectSchema.safeParse({ ...goodProject, description: "curta" }).success).toBe(false);
    expect(projectSchema.safeParse({ ...goodProject, paymentNote: "x".repeat(301) }).success).toBe(false);
  });
  it("deadline and difficulty are optional (D-108): empty clears the field", () => {
    const parsed = projectSchema.parse(goodProject);
    expect(parsed).toMatchObject({ deadline: null, difficulty: null });
  });
  it("accepts a valid deadline and difficulty", () => {
    const parsed = projectSchema.parse({ ...goodProject, deadline: "2027-01-10", difficulty: "mid" });
    expect(parsed).toMatchObject({ deadline: "2027-01-10", difficulty: "mid" });
  });
  it("rejects a malformed deadline or an unknown difficulty", () => {
    expect(projectSchema.safeParse({ ...goodProject, deadline: "10/01/2027" }).success).toBe(false);
    expect(projectSchema.safeParse({ ...goodProject, difficulty: "expert" }).success).toBe(false);
  });
});

describe("proposalSchema (message only, D-26)", () => {
  it("requires 20 to 2000 characters", () => {
    expect(proposalSchema.safeParse({ message: "curta" }).success).toBe(false);
    expect(proposalSchema.safeParse({ message: "x".repeat(20) }).success).toBe(true);
    expect(proposalSchema.safeParse({ message: "x".repeat(2001) }).success).toBe(false);
  });
  it("ignores any extra field such as a price or deadline", () => {
    const parsed = proposalSchema.parse({ message: "x".repeat(30), price: "999", deadline: "hoje" });
    expect(Object.keys(parsed)).toEqual(["message"]);
  });
});

describe("reviewSchema", () => {
  it("approving needs no reason", () => {
    expect(reviewSchema.safeParse({ decision: "approve", note: "" }).success).toBe(true);
  });
  it("rejecting needs a reason of at least 10 characters", () => {
    expect(reviewSchema.safeParse({ decision: "reject", note: "curto" }).success).toBe(false);
    expect(reviewSchema.safeParse({ decision: "reject", note: "Descreva melhor o escopo." }).success).toBe(true);
  });
  it("rejects an unknown decision", () => {
    expect(reviewSchema.safeParse({ decision: "maybe", note: "" }).success).toBe(false);
  });
});

describe("grantStaffSchema", () => {
  it("accepts only the two staff roles and a valid e-mail", () => {
    expect(grantStaffSchema.safeParse({ email: "Ana@Example.com", role: "moderator" }).success).toBe(true);
    expect(grantStaffSchema.safeParse({ email: "ana@example.com", role: "superuser" }).success).toBe(false);
    expect(grantStaffSchema.safeParse({ email: "sem-arroba", role: "moderator" }).success).toBe(false);
  });
});

describe("messageForDbError", () => {
  it.each([
    [{ message: "forbidden" }, /permissão/],
    [{ message: "invalid_state" }, /estado atual/],
    [{ message: "project_not_open" }, /não está recebendo/],
    [{ message: "already_proposed" }, /já tem uma proposta/],
    [{ message: "cannot_review_own_project" }, /seu próprio projeto/],
    [{ message: "too_many_project_skills" }, /máximo 10 tecnologias/],
    [{ message: "invalid_difficulty" }, /nível válido/],
    [{ message: "too_many_filters" }, /máximo 5 tecnologias/],
    [{ message: "unauthenticated" }, /Entre para/],
    [{ code: "23514", message: "check violation" }, /limites permitidos/],
  ])("translates %j", (error, expected) => {
    expect(messageForDbError(error)).toMatch(expected);
  });

  it("never shows raw database text to the user", () => {
    const message = messageForDbError({ message: 'duplicate key value violates unique constraint "proposals_one_active"' });
    expect(message).not.toMatch(/duplicate|constraint|proposals_one_active/);
  });
});
