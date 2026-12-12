// @vitest-environment node
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let moderator: string;
let administrator: string;
let target: string;
let outsider: string;

const JUSTIFICATION = "Linguagem ofensiva repetida em comentários de projeto.";

beforeAll(async () => {
  db = await newDb();
  moderator = await addUser(db, { email: "mod@example.com", role: "client", name: "Moderadora" });
  administrator = await addUser(db, { email: "admin@example.com", role: "client", name: "Admin" });
  target = await addUser(db, { email: "alvo@example.com", role: "developer", name: "Alvo" });
  outsider = await addUser(db, { email: "fora@example.com", role: "developer", name: "Fora" });
  await makeStaff(db, moderator, "moderator");
  await makeStaff(db, administrator, "administrator");
}, 60_000);

const applyMeasure = (
  who: ReturnType<typeof user>,
  measure: string,
  opts: { target?: string; expiresAt?: string | null; report?: string | null } = {},
) =>
  as(db, who, (d) =>
    d.query<{ id: string }>("select public.apply_staff_measure($1, $2, $3, $4, $5, $6) as id", [
      opts.target ?? target,
      measure,
      JUSTIFICATION,
      null,
      opts.report ?? null,
      opts.expiresAt ?? null,
    ]),
  );

describe("apply_staff_measure", () => {
  it("moderator with 2FA applies a light measure (orientação)", async () => {
    const result = await applyMeasure(user(moderator, "aal2"), "orientacao");
    expect(result.rows[0]?.id).toBeTruthy();
  });

  it("moderator without 2FA is refused", async () => {
    const failure = await failureOf(applyMeasure(user(moderator, "aal1"), "advertencia"));
    expect(failure?.code).toBe("42501");
  });

  it("a non-staff user is refused", async () => {
    const failure = await failureOf(applyMeasure(user(outsider, "aal1"), "orientacao"));
    expect(failure?.code).toBe("42501");
  });

  it("moderator cannot apply restrição temporária (administrator only)", async () => {
    const failure = await failureOf(
      applyMeasure(user(moderator, "aal2"), "restricao_temporaria", { expiresAt: "2027-01-01T00:00:00Z" }),
    );
    expect(failure?.code).toBe("42501");
  });

  it("administrator applies restrição temporária with an end date", async () => {
    const result = await applyMeasure(user(administrator, "aal2"), "restricao_temporaria", {
      expiresAt: "2027-01-01T00:00:00Z",
    });
    expect(result.rows[0]?.id).toBeTruthy();
  });

  it("restrição temporária without an end date is refused", async () => {
    const failure = await failureOf(applyMeasure(user(administrator, "aal2"), "suspensao_temporaria"));
    expect(failure?.code).toBe("23514");
  });

  it("staff cannot apply a measure to themselves", async () => {
    const failure = await failureOf(applyMeasure(user(administrator, "aal2"), "orientacao", { target: administrator }));
    expect(failure?.code).toBe("23514");
  });

  it("linking to an unknown report is refused", async () => {
    const failure = await failureOf(applyMeasure(user(moderator, "aal2"), "orientacao", { report: randomUUID() }));
    expect(failure?.code).toBe("P0002");
  });
});

describe("visibility and appeal", () => {
  it("the target sees their own measures; an unrelated user sees none", async () => {
    const own = await as(db, user(target, "aal1"), (d) => d.query("select id from public.staff_measures"));
    expect(own.rows.length).toBeGreaterThan(0);
    const other = await as(db, user(outsider, "aal1"), (d) => d.query("select id from public.staff_measures"));
    expect(other.rows.length).toBe(0);
  });

  it("staff sees every measure", async () => {
    const staffView = await as(db, user(moderator, "aal2"), (d) => d.query("select id from public.staff_measures"));
    expect(staffView.rows.length).toBeGreaterThan(0);
  });

  it("the target appeals once; a second appeal on the same measure is refused", async () => {
    const applied = await applyMeasure(user(moderator, "aal2"), "advertencia");
    const measureId = applied.rows[0]?.id as string;

    await as(db, user(target, "aal1"), (d) =>
      d.query("select public.appeal_staff_measure($1, $2)", [measureId, "Não fiz o que foi descrito, pode rever?"]),
    );
    const row = await as(db, user(target, "aal1"), (d) =>
      d.query<{ appeal_text: string | null }>("select appeal_text from public.staff_measures where id = $1", [measureId]),
    );
    expect(row.rows[0]?.appeal_text).toContain("Não fiz");

    const failure = await failureOf(
      as(db, user(target, "aal1"), (d) => d.query("select public.appeal_staff_measure($1, $2)", [measureId, "De novo, mais uma vez."])),
    );
    expect(failure?.code).toBe("55000");
  });

  it("someone else cannot appeal another person's measure", async () => {
    const applied = await applyMeasure(user(moderator, "aal2"), "orientacao");
    const measureId = applied.rows[0]?.id as string;
    const failure = await failureOf(
      as(db, user(outsider, "aal1"), (d) => d.query("select public.appeal_staff_measure($1, $2)", [measureId, "Isso não é sobre mim."])),
    );
    expect(failure?.code).toBe("42501");
  });
});
