// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
let client: string;
let dev: string;
let other: string;
let privateDev: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
  other = await addUser(db, { email: "o@example.com", role: "developer", name: "Outro" });
  privateDev = await addUser(db, { email: "p@example.com", role: "developer", name: "Privado" });
  await db.query("update public.profiles set is_public = false where id = $1", [privateDev]);
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const set = (who: Who, id: string, column: string, value: unknown) =>
  call(who, `update public.profiles set ${column} = $2 where id = $1`, [id, value]);
type Row = { headline: string | null; experience_level: string | null; languages: string[] | null };
const read = async (who: Who, id: string) =>
  (await call(who, "select headline, experience_level, languages from public.profiles where id = $1", [id])).rows[0] as Row | undefined;

describe("developer professional profile", () => {
  it("lets the owner save every field", async () => {
    const sql = `update public.profiles set headline = 'Dev front-end', specialty = 'Acessibilidade',
      experience_level = 'junior', location = 'Salvador, BA', languages = array['Português','Inglês'],
      availability = 'available', work_mode = 'remote',
      linkedin_url = 'https://www.linkedin.com/in/ana-souza', website_url = 'https://ana.dev.br' where id = $1`;
    expect(await failureOf(call(user(dev), sql, [dev]))).toBeNull();
    expect(await read(ANON, dev)).toMatchObject({ headline: "Dev front-end", experience_level: "junior", languages: ["Português", "Inglês"] });
  });

  it("does not let another account change them", async () => {
    await set(user(other), dev, "headline", "Invadido");
    expect((await read(ANON, dev))?.headline).toBe("Dev front-end");
  });

  it("is hidden from visitors when the profile is private, and visible to the owner", async () => {
    await set(user(privateDev), privateDev, "headline", "Perfil privado");
    expect(await read(ANON, privateDev)).toBeUndefined();
    expect((await read(user(privateDev), privateDev))?.headline).toBe("Perfil privado");
  });

  it("is refused for a client, even straight through the API role", async () => {
    expect(await failureOf(set(user(client), client, "headline", "CEO"))).not.toBeNull();
    expect(await failureOf(set(user(client), client, "languages", ["PT"]))).not.toBeNull();
  });

  it.each([
    ["experience_level", "guru"],
    ["availability", "maybe"],
    ["work_mode", "mars"],
    ["headline", "x"],
    ["headline", "y".repeat(81)],
    ["linkedin_url", "https://evil.example/in/ana"],
    ["linkedin_url", "http://www.linkedin.com/in/ana-souza"],
    ["website_url", "javascript:alert(1)"],
    ["website_url", "https://has space.com"],
    ["languages", ["a", "b", "c", "d", "e", "f", "g", "h", "i"]],
    ["languages", []],
  ])("rejects an invalid %s (%j)", async (column, value) => {
    expect(await failureOf(set(user(dev), dev, column, value))).not.toBeNull();
  });

  it("can be cleared back to nothing", async () => {
    expect(await failureOf(set(user(dev), dev, "headline", null))).toBeNull();
    expect(await failureOf(set(user(dev), dev, "languages", null))).toBeNull();
  });

  it("cannot be written through the id or role columns of someone else (no new write path)", async () => {
    expect(await failureOf(call(user(dev), "update public.profiles set role = 'client' where id = $1", [dev]))).not.toBeNull();
  });
});
