// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, makeStaff, newDb, user } from "./harness";

let db: Db;
let dev: string;
let dev2: string;
let company: string;
let lead: string;
let other: string;
let mod: string;
let team: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };
const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const DESCRIPTION = "Equipe de desenvolvimento web focada em acessibilidade e entregas pequenas.";
const PNG = "image/png";

beforeAll(async () => {
  db = await newDb();
  dev = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev Um" });
  dev2 = await addUser(db, { email: "d2@example.com", role: "developer", name: "Dev Dois" });
  company = await addUser(db, { email: "c@example.com", role: "client", name: "Empresa" });
  lead = await addUser(db, { email: "l@example.com", role: "developer", name: "Líder" });
  other = await addUser(db, { email: "o@example.com", role: "developer", name: "Outro" });
  mod = await addUser(db, { email: "m@example.com", role: "client", name: "Moderadora" });
  await makeStaff(db, mod, "moderator");
  team = ((await call(user(lead), "select public.create_team('Equipe Imagem'::text) as id")).rows[0] as { id: string }).id;
}, 60_000);

const register = (who: Who, teamId: string | null, purpose: string, path: string, size = 1000) =>
  call(who, "select public.register_profile_image($1, $2::text, $3::text, $4::text, $5) as old", [teamId, purpose, path, PNG, size]);
const rows = async () => (await db.query("select * from public.profile_images order by created_at")).rows as Record<string, unknown>[];
const publicPaths = async (who: Who, profiles: string[] | null, teams: string[] | null = null) =>
  (await call(who, "select * from public.get_public_image_paths($1::uuid[], $2::uuid[])", [profiles, teams])).rows as Record<string, unknown>[];

describe("register_profile_image", () => {
  it("a developer registers a photo as pending and gets no old path", async () => {
    const r = await register(user(dev), null, "photo", `p/${dev}/photo-1.png`);
    expect((r.rows[0] as { old: string | null }).old).toBeNull();
    const [row] = await rows();
    expect(row).toMatchObject({ profile_id: dev, purpose: "photo", status: "pending" });
  });

  it("replacing returns the old path and goes back to pending", async () => {
    const r = await register(user(dev), null, "photo", `p/${dev}/photo-2.png`);
    expect((r.rows[0] as { old: string }).old).toBe(`p/${dev}/photo-1.png`);
    expect((await rows()).filter((x) => x.profile_id === dev)).toHaveLength(1);
  });

  it("enforces role and purpose: developer photo only, company logo and cover only, team logo only", async () => {
    expect(await failureOf(register(user(dev), null, "logo", `p/${dev}/x.png`))).not.toBeNull();
    expect(await failureOf(register(user(company), null, "photo", `p/${company}/x.png`))).not.toBeNull();
    expect(await failureOf(register(user(company), null, "logo", `p/${company}/logo.png`))).toBeNull();
    expect(await failureOf(register(user(company), null, "cover", `p/${company}/cover.png`, 3_000_000))).toBeNull();
    expect(await failureOf(register(user(lead), team, "cover", `t/${team}/x.png`))).not.toBeNull();
  });

  it("enforces size per purpose and the path prefix", async () => {
    expect(await failureOf(register(user(dev2), null, "photo", `p/${dev2}/a.png`, 2_100_000))).not.toBeNull();
    expect(await failureOf(register(user(dev2), null, "photo", `p/${dev2}/a.png`, 0))).not.toBeNull();
    expect(await failureOf(register(user(dev2), null, "photo", `p/${dev}/a.png`))).not.toBeNull();
    expect(await failureOf(register(user(dev2), null, "photo", `../p/${dev2}/a.png`))).not.toBeNull();
  });

  it("only the team leader writes the team logo", async () => {
    expect(await failureOf(register(user(other), team, "logo", `t/${team}/l.png`))).not.toBeNull();
    expect(await failureOf(register(user(lead), team, "logo", `t/${team}/l.png`))).toBeNull();
    expect(await failureOf(register(user(lead), team, "logo", `t/other/l2.png`))).not.toBeNull();
  });

  it("visitors cannot register", async () => {
    expect(await failureOf(register(ANON, null, "photo", "p/x/a.png"))).not.toBeNull();
  });
});

describe("visibility and moderation", () => {
  it("nothing is public while pending", async () => {
    expect(await publicPaths(ANON, [dev, company], [team])).toHaveLength(0);
  });

  it("the owner reads their own rows, others read none, and nobody writes the table directly", async () => {
    expect((await call(user(dev), "select * from public.profile_images")).rows).toHaveLength(1);
    expect((await call(user(other), "select * from public.profile_images")).rows).toHaveLength(0);
    expect((await call(user(lead), "select * from public.profile_images")).rows).toHaveLength(1);
    expect(await failureOf(call(user(dev), "update public.profile_images set status = 'approved'"))).not.toBeNull();
    expect(await failureOf(call(ANON, "select * from public.profile_images"))).not.toBeNull();
  });

  it("only staff with 2FA lists and reviews the queue", async () => {
    expect(await failureOf(call(user(dev), "select * from public.list_pending_images()"))).not.toBeNull();
    expect(await failureOf(call(user(mod), "select * from public.list_pending_images()"))).not.toBeNull();
    const list = (await call(user(mod, "aal2"), "select * from public.list_pending_images()")).rows as { owner_name: string }[];
    expect(list.length).toBe(4);
    expect(list.map((x) => x.owner_name)).toContain("Equipe Imagem");
  });

  it("rejecting needs a reason, notifies the owner and keeps the image offline", async () => {
    const id = (await rows()).find((x) => x.profile_id === dev)!.id as string;
    expect(await failureOf(call(user(mod, "aal2"), "select public.review_profile_image($1, false, null::text)", [id]))).not.toBeNull();
    expect(await failureOf(call(user(mod, "aal2"), "select public.review_profile_image($1, false, 'Contém dados pessoais.'::text)", [id]))).toBeNull();
    const row = (await rows()).find((x) => x.id === id)!;
    expect(row).toMatchObject({ status: "rejected", rejection_reason: "Contém dados pessoais." });
    const note = (await call(user(dev), "select title from public.notifications where kind = 'image_review'")).rows as { title: string }[];
    expect(note[0]?.title).toBe("Imagem não aprovada");
    expect(await failureOf(call(user(mod, "aal2"), "select public.review_profile_image($1, true, null::text)", [id]))).not.toBeNull();
    expect(await publicPaths(ANON, [dev])).toHaveLength(0);
  });

  it("a replaced image is pending again, with the rejection cleared", async () => {
    await register(user(dev), null, "photo", `p/${dev}/photo-3.png`);
    expect(await rows()).toContainEqual(expect.objectContaining({ profile_id: dev, status: "pending", rejection_reason: null }));
  });

  it("approved images are public only while the owner is public", async () => {
    for (const r of await rows()) {
      await call(user(mod, "aal2"), "select public.review_profile_image($1, true, null::text)", [r.id]);
    }
    // developers are public by default; a company and a team start private
    expect((await publicPaths(ANON, [dev, company], [team])).map((x) => x.purpose)).toEqual(["photo"]);
    await db.query("update public.profiles set is_public = true where id = $1", [company]);
    await call(user(lead), "select public.update_team_profile($1,$2::text,null::text[],null::text,null::text,null::text,true)", [team, DESCRIPTION]);
    expect(await publicPaths(ANON, [dev, company], [team])).toHaveLength(4);
    await db.query("update public.profiles set is_public = false where id = $1", [dev]);
    expect((await publicPaths(ANON, [dev, company], [team])).map((x) => x.purpose).sort()).toEqual(["cover", "logo", "logo"]);
    expect(await publicPaths(ANON, null, null)).toHaveLength(0);
  });

  it("staff cannot review their own image", async () => {
    const r = await call(user(mod, "aal2"), "select public.register_profile_image(null::uuid, 'logo'::text, $1::text, $2::text, 1000)", [`p/${mod}/logo.png`, PNG]);
    expect(r.rows).toHaveLength(1);
    const id = (await rows()).find((x) => x.profile_id === mod)!.id as string;
    expect(await failureOf(call(user(mod, "aal2"), "select public.review_profile_image($1, true, null::text)", [id]))).not.toBeNull();
  });

  it("removing deletes the row, returns the path, and only for the owner", async () => {
    const r = await call(user(dev), "select public.remove_profile_image(null::uuid, 'photo'::text) as old");
    expect((r.rows[0] as { old: string }).old).toBe(`p/${dev}/photo-3.png`);
    expect(await failureOf(call(user(other), "select public.remove_profile_image($1, 'logo'::text)", [team]))).not.toBeNull();
    expect(await failureOf(call(user(lead), "select public.remove_profile_image($1, 'logo'::text)", [team]))).toBeNull();
  });
});

describe("storage policies", () => {
  const insertObject = (who: Who, name: string) =>
    call(who, "insert into storage.objects (bucket_id, name) values ('images', $1)", [name]);

  it("the owner writes only under their own prefix; the team leader under the team prefix", async () => {
    expect(await failureOf(insertObject(user(dev), `p/${dev}/ok.png`))).toBeNull();
    expect(await failureOf(insertObject(user(dev), `p/${dev2}/no.png`))).not.toBeNull();
    expect(await failureOf(insertObject(user(lead), `t/${team}/ok.png`))).toBeNull();
    expect(await failureOf(insertObject(user(other), `t/${team}/no.png`))).not.toBeNull();
    expect(await failureOf(insertObject(user(dev), "x/anything.png"))).not.toBeNull();
    expect(await failureOf(insertObject(ANON, `p/${dev}/anon.png`))).not.toBeNull();
  });

  it("the bucket is private and limited to jpeg, png and webp up to 4 MB", async () => {
    const b = (await db.query("select * from storage.buckets where id = 'images'")).rows[0] as Record<string, unknown>;
    expect(b).toMatchObject({ public: false, file_size_limit: 4194304 });
    expect(b.allowed_mime_types).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });

  it("nobody but the owner removes a file", async () => {
    await call(user(other), "delete from storage.objects where name = $1", [`p/${dev}/ok.png`]);
    expect((await db.query("select 1 from storage.objects where name = $1", [`p/${dev}/ok.png`])).rows).toHaveLength(1);
    await call(user(dev), "delete from storage.objects where name = $1", [`p/${dev}/ok.png`]);
    expect((await db.query("select 1 from storage.objects where name = $1", [`p/${dev}/ok.png`])).rows).toHaveLength(0);
  });
});
