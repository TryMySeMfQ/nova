// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let company: string;
let privateCompany: string;
let dev: string;
let mod: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const MESSAGE = "Tenho experiência com o assunto e posso entregar em duas semanas.";

beforeAll(async () => {
  db = await newDb();
  company = await addUser(db, { email: "c@example.com", role: "client", name: "Empresa Aberta" });
  privateCompany = await addUser(db, { email: "p@example.com", role: "client", name: "Empresa Fechada" });
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const set = (who: Who, id: string, column: string, value: unknown) =>
  call(who, `update public.profiles set ${column} = $2 where id = $1`, [id, value]);
const visible = async (who: Who, id: string) =>
  (await call(who, "select display_name, sector from public.profiles where id = $1", [id])).rows[0] as
    | { display_name: string; sector: string | null }
    | undefined;
const contact = async (who: Who, id: string) =>
  (await call(who, "select email, phone, is_public from public.company_contacts where profile_id = $1", [id])).rows[0] as
    | { email: string | null; phone: string | null; is_public: boolean }
    | undefined;
const saveContact = (who: Who, email: string | null, phone: string | null, pub: boolean) =>
  call(who, "select public.set_company_contact($1::text, $2::text, $3::boolean)", [email, phone, pub]);

describe("company profile fields", () => {
  it("lets a company fill sector, year, size, location, site and its LinkedIn company page", async () => {
    const sql = `update public.profiles set sector = 'Logística', founded_year = 2010, company_size = '11-50',
      location = 'Salvador, BA', website_url = 'https://empresa.example.com',
      linkedin_url = 'https://www.linkedin.com/company/empresa-aberta', is_public = true where id = $1`;
    expect(await failureOf(call(user(company), sql, [company]))).toBeNull();
    expect(await visible(ANON, company)).toMatchObject({ display_name: "Empresa Aberta", sector: "Logística" });
  });

  it("keeps a company private by default and hidden from visitors until it opts in", async () => {
    expect(await visible(ANON, privateCompany)).toBeUndefined();
    expect((await visible(user(privateCompany), privateCompany))?.display_name).toBe("Empresa Fechada");
  });

  it("does not let another account change a company profile", async () => {
    await set(user(dev), company, "sector", "Invadido");
    expect((await visible(ANON, company))?.sector).toBe("Logística");
  });

  it.each([
    ["founded_year", 1700],
    ["founded_year", 2200],
    ["company_size", "gigante"],
    ["sector", "x"],
    ["linkedin_url", "https://www.linkedin.com/in/uma-pessoa"],
    ["linkedin_url", "https://evil.example/company/x"],
  ])("rejects an invalid %s (%j) for a company", async (column, value) => {
    expect(await failureOf(set(user(company), company, column, value))).not.toBeNull();
  });

  it("keeps person-only fields off companies and company-only fields off developers", async () => {
    expect(await failureOf(set(user(company), company, "headline", "CEO"))).not.toBeNull();
    expect(await failureOf(set(user(dev), dev, "sector", "Logística"))).not.toBeNull();
    expect(await failureOf(set(user(dev), dev, "company_size", "1-10"))).not.toBeNull();
    // A developer still uses the person LinkedIn address, never a company page.
    expect(await failureOf(set(user(dev), dev, "linkedin_url", "https://www.linkedin.com/company/x1y2"))).not.toBeNull();
    expect(await failureOf(set(user(dev), dev, "linkedin_url", "https://www.linkedin.com/in/dev-um"))).toBeNull();
  });

  it("does not change what existed before: a developer profile is public as before and role cannot change", async () => {
    expect((await visible(ANON, dev))?.display_name).toBe("Dev");
    expect(await failureOf(call(user(company), "update public.profiles set role = 'developer' where id = $1", [company]))).not.toBeNull();
  });
});

describe("company contact", () => {
  it("is private by default: even on a public profile, visitors and others do not read it", async () => {
    expect(await failureOf(saveContact(user(company), "contato@empresa.example.com", "+55 71 99999-0000", false))).toBeNull();
    expect(await contact(ANON, company)).toBeUndefined();
    expect(await contact(user(dev), company)).toBeUndefined();
    expect(await contact(user(privateCompany), company)).toBeUndefined();
    expect(await contact(user(company), company)).toMatchObject({ email: "contato@empresa.example.com", is_public: false });
  });

  it("becomes readable by everyone only when the company publishes it", async () => {
    await saveContact(user(company), "contato@empresa.example.com", null, true);
    expect(await contact(ANON, company)).toMatchObject({ email: "contato@empresa.example.com", phone: null, is_public: true });
  });

  it("is hidden again when the company profile turns private, even if the contact was marked public", async () => {
    await set(user(company), company, "is_public", false);
    expect(await contact(ANON, company)).toBeUndefined();
    await set(user(company), company, "is_public", true);
  });

  it("can only be written through the function, by a company, with valid data", async () => {
    expect(await failureOf(saveContact(user(dev), "x@example.com", null, true))).not.toBeNull();
    expect(await failureOf(saveContact(ANON, "x@example.com", null, true))).not.toBeNull();
    expect(await failureOf(saveContact(user(company), "sem-arroba", null, false))).not.toBeNull();
    expect(await failureOf(saveContact(user(company), null, "abc", false))).not.toBeNull();
    expect(
      await failureOf(call(user(company), "update public.company_contacts set is_public = true where profile_id = $1", [company])),
    ).not.toBeNull();
    expect(
      await failureOf(call(user(company), "insert into public.company_contacts (profile_id, is_public) values ($1, true)", [privateCompany])),
    ).not.toBeNull();
  });

  it("can be cleared", async () => {
    await saveContact(user(company), null, null, false);
    expect(await contact(user(company), company)).toMatchObject({ email: null, phone: null });
  });
});

describe("company_public_stats", () => {
  async function project(title: string, complete: boolean) {
    const id = (
      await as(db, user(company), (d) =>
        d.query("select public.create_project($1::text,'Descrição longa o bastante para o projeto de testes.',100000,200000,null::text,1) as id", [title]),
      )
    ).rows[0] as { id: string };
    await call(user(company), "select public.submit_project($1)", [id.id]);
    await call(user(mod, "aal2"), "select public.review_project($1, true, null::text)", [id.id]);
    if (complete) {
      const proposal = (await call(user(dev), "select public.send_proposal($1, $2::text) as id", [id.id, MESSAGE])).rows[0] as { id: string };
      const contract = (await call(user(company), "select public.accept_proposal($1) as id", [proposal.id])).rows[0] as { id: string };
      await call(user(company), "select public.confirm_completion($1)", [contract.id]);
      await call(user(dev), "select public.confirm_completion($1)", [contract.id]);
    }
  }
  const stats = async (who: Who, id: string) =>
    (await call(who, "select published_projects, completed_projects from public.company_public_stats($1)", [id])).rows as {
      published_projects: number;
      completed_projects: number;
    }[];

  it("counts published and completed projects of a public company only", async () => {
    await project("Projeto publicado um", false);
    await project("Projeto concluido um", true);
    expect(await stats(ANON, company)).toEqual([{ published_projects: 1, completed_projects: 1 }]);
  });

  it("returns nothing for a private company, a developer and an unknown id", async () => {
    expect(await stats(ANON, privateCompany)).toEqual([]);
    expect(await stats(ANON, dev)).toEqual([]);
    expect(await stats(ANON, "00000000-0000-0000-0000-000000000000")).toEqual([]);
  });

  it("exposes only the two counters", async () => {
    const { fields } = await call(ANON, "select * from public.company_public_stats($1)", [company]);
    expect(fields.map((f) => f.name)).toEqual(["published_projects", "completed_projects"]);
  });
});

describe("gamification is untouched by company profiles", () => {
  it("does not create XP or badges for a company that goes public", async () => {
    const { rows } = await db.query("select count(*)::int as n from public.xp_events where user_id = $1", [company]);
    expect((rows[0] as { n: number }).n).toBe(0);
  });
});
