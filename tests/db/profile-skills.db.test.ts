// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

let db: Db;
let client: string;
let lead: string;
let alice: string; // public developer
let bob: string; // public developer
let carol: string; // PRIVATE developer
let outsider: string; // public developer without tags
let skill: Record<string, string>; // slug -> id

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "client@example.com", role: "client", name: "Contratante" });
  lead = await addUser(db, { email: "lead@example.com", role: "developer", name: "Líder" });
  alice = await addUser(db, { email: "alice@example.com", role: "developer", name: "Alice" });
  bob = await addUser(db, { email: "bob@example.com", role: "developer", name: "Bob" });
  carol = await addUser(db, { email: "carol@example.com", role: "developer", name: "Carol" });
  outsider = await addUser(db, { email: "out@example.com", role: "developer", name: "Fora" });
  // Developer profiles are public by default (D-06); carol opts out.
  await db.query("update public.profiles set is_public = false where id = $1", [carol]);
  const { rows } = await db.query<{ slug: string; id: string }>("select slug, id from public.skills");
  skill = Object.fromEntries(rows.map((r) => [r.slug, r.id]));
}, 60_000);

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));
const setSkills = (who: string, slugs: string[]) =>
  call(user(who), "select public.set_profile_skills($1::uuid[])", [slugs.map((s) => skill[s])]);
const tagsOf = async (profile: string) =>
  (await db.query<{ slug: string }>(
    "select s.slug from public.profile_skills ps join public.skills s on s.id = ps.skill_id where ps.profile_id = $1 order by s.slug",
    [profile],
  )).rows.map((r) => r.slug);
const search = async (who: Who, slugs: string[] = [], limit = 24, offset = 0) =>
  (await call(who, "select * from public.search_developers($1::text[], $2, $3)", [slugs, limit, offset])).rows as {
    id: string;
    display_name: string;
    skills: { slug: string }[];
    total_count: string;
  }[];

describe("set_profile_skills", () => {
  it("a developer sets, replaces and clears their own tags", async () => {
    await setSkills(alice, ["react", "typescript", "nodejs"]);
    expect(await tagsOf(alice)).toEqual(["nodejs", "react", "typescript"]);
    await setSkills(alice, ["react", "python"]);
    expect(await tagsOf(alice)).toEqual(["python", "react"]);
    await setSkills(alice, []);
    expect(await tagsOf(alice)).toEqual([]);
    await setSkills(alice, ["react", "typescript", "nodejs"]);
  });

  it("accepts exactly 15 tags and refuses 16 (D-76), leaving the previous set untouched", async () => {
    const all = Object.keys(skill);
    await setSkills(bob, all.slice(0, 15));
    expect(await tagsOf(bob)).toHaveLength(15);
    const failure = await failureOf(setSkills(bob, all.slice(0, 16)));
    expect(failure?.code).toBe("23514");
    expect(failure?.message).toContain("too_many_skills");
    expect(await tagsOf(bob)).toHaveLength(15);
    await setSkills(bob, ["react", "nodejs", "python"]);
  });

  it("refuses duplicates, unknown ids and null entries", async () => {
    const dup = await failureOf(call(user(bob), "select public.set_profile_skills($1::uuid[])", [[skill.react, skill.react]]));
    expect(dup?.code).toBe("23514");
    const unknown = await failureOf(
      call(user(bob), "select public.set_profile_skills($1::uuid[])", [["00000000-0000-0000-0000-000000000000"]]),
    );
    expect(unknown?.code).toBe("23514");
    const withNull = await failureOf(call(user(bob), "select public.set_profile_skills(array[$1::uuid, null])", [skill.react]));
    expect(withNull?.code).toBe("23514");
    expect(await tagsOf(bob)).toEqual(["nodejs", "python", "react"]);
  });

  it("a null argument clears the tags", async () => {
    await setSkills(outsider, ["docker"]);
    await call(user(outsider), "select public.set_profile_skills(null::uuid[])");
    expect(await tagsOf(outsider)).toEqual([]);
  });

  it("a client and a visitor cannot set tags", async () => {
    expect((await failureOf(setSkills(client, ["react"])))?.code).toBe("42501");
    expect((await failureOf(call(ANON, "select public.set_profile_skills($1::uuid[])", [[skill.react]])))?.code).toBe("42501");
    expect(await tagsOf(client)).toEqual([]);
  });

  it("a user only changes their own tags: the function has no profile argument", async () => {
    await setSkills(carol, ["figma"]);
    expect(await tagsOf(carol)).toEqual(["figma"]);
    expect(await tagsOf(alice)).toEqual(["nodejs", "react", "typescript"]);
  });
});

describe("profile_skills table access", () => {
  it("cannot be written directly through the API", async () => {
    for (const who of [ANON, user(alice), user(client)]) {
      expect(
        await failureOf(call(who, "insert into public.profile_skills (profile_id, skill_id) values ($1, $2)", [alice, skill.docker])),
      ).not.toBeNull();
    }
    expect(await failureOf(call(user(alice), "delete from public.profile_skills where profile_id = $1", [alice]))).not.toBeNull();
    expect(await failureOf(call(user(alice), "update public.profile_skills set skill_id = $1 where profile_id = $2", [skill.docker, alice]))).not.toBeNull();
    expect(await tagsOf(alice)).toEqual(["nodejs", "react", "typescript"]);
  });

  it("tags of a public developer are readable by everyone", async () => {
    for (const who of [ANON, user(client), user(bob)]) {
      const { rows } = await call(who, "select count(*)::int as n from public.profile_skills where profile_id = $1", [alice]);
      expect((rows[0] as { n: number }).n).toBe(3);
    }
  });

  it("tags of a private profile are readable only by the owner", async () => {
    for (const who of [ANON, user(client), user(alice), user(lead)]) {
      const { rows } = await call(who, "select count(*)::int as n from public.profile_skills where profile_id = $1", [carol]);
      expect((rows[0] as { n: number }).n).toBe(0);
    }
    const { rows } = await call(user(carol), "select count(*)::int as n from public.profile_skills where profile_id = $1", [carol]);
    expect((rows[0] as { n: number }).n).toBe(1);
  });

  it("tags disappear when the profile becomes private and return when public again", async () => {
    await db.query("update public.profiles set is_public = false where id = $1", [bob]);
    expect(
      (await call(user(alice), "select count(*)::int as n from public.profile_skills where profile_id = $1", [bob])).rows[0],
    ).toEqual({ n: 0 });
    await db.query("update public.profiles set is_public = true where id = $1", [bob]);
    expect(
      (await call(user(alice), "select count(*)::int as n from public.profile_skills where profile_id = $1", [bob])).rows[0],
    ).toEqual({ n: 3 });
  });
});

describe("search_developers", () => {
  it("is not executable by visitors (D-78)", async () => {
    expect(await failureOf(call(ANON, "select * from public.search_developers()"))).not.toBeNull();
  });

  it("lists only public developers: never private profiles or clients", async () => {
    const names = (await search(user(client))).map((r) => r.display_name);
    expect(names).toEqual(expect.arrayContaining(["Alice", "Bob", "Líder", "Fora"]));
    expect(names).not.toContain("Carol");
    expect(names).not.toContain("Contratante");
  });

  it("does not leak a private profile to someone who can read it for team reasons", async () => {
    // carol becomes a team mate of lead: the teams policies let lead read carol's profile row.
    await db.query("update public.profiles set is_public = false where id = $1", [carol]);
    const team = (await call(user(lead), "select public.create_team('Equipe Privacidade') as id")).rows[0] as { id: string };
    await db.query("insert into public.team_members (team_id, developer_id) values ($1, $2)", [team.id, carol]);
    const readable = await call(user(lead), "select display_name from public.profiles where id = $1", [carol]);
    expect(readable.rows).toHaveLength(1); // the policy really exposes it...
    expect((await search(user(lead))).map((r) => r.display_name)).not.toContain("Carol"); // ...but the search does not
    expect((await search(user(lead), ["figma"])).map((r) => r.display_name)).not.toContain("Carol");
  });

  it("filters by one tag", async () => {
    const names = (await search(user(client), ["react"])).map((r) => r.display_name).sort();
    expect(names).toEqual(["Alice", "Bob"]);
  });

  it("requires ALL the selected tags (D-77)", async () => {
    expect((await search(user(client), ["react", "typescript"])).map((r) => r.display_name)).toEqual(["Alice"]);
    expect((await search(user(client), ["react", "python"])).map((r) => r.display_name)).toEqual(["Bob"]);
    expect(await search(user(client), ["react", "figma"])).toEqual([]);
  });

  it("returns each person's tags, ordered by category and name", async () => {
    const [found] = await search(user(client), ["typescript"]);
    // Back-end (Node.js) comes before Front-end (React, TypeScript).
    expect(found.skills.map((s) => s.slug)).toEqual(["nodejs", "react", "typescript"]);
  });

  it("ignores duplicated slugs in the filter", async () => {
    expect((await search(user(client), ["react", "react"])).map((r) => r.display_name).sort()).toEqual(["Alice", "Bob"]);
  });

  it("returns nothing for a slug that is not in the catalog", async () => {
    expect(await search(user(client), ["nao-existe"])).toEqual([]);
    expect(await search(user(client), ["react", "nao-existe"])).toEqual([]);
  });

  it("refuses more than 5 filters", async () => {
    const failure = await failureOf(search(user(client), ["react", "nodejs", "python", "docker", "figma", "sql"]));
    expect(failure?.code).toBe("23514");
  });

  it("orders newest members first and paginates with a stable total (D-80)", async () => {
    await db.query("update public.profiles set created_at = now() - interval '3 days' where id = $1", [alice]);
    await db.query("update public.profiles set created_at = now() - interval '2 days' where id = $1", [bob]);
    await db.query("update public.profiles set created_at = now() - interval '1 day' where id = $1", [outsider]);
    const all = await search(user(client));
    const order = all.map((r) => r.display_name);
    expect(order.indexOf("Fora")).toBeLessThan(order.indexOf("Bob"));
    expect(order.indexOf("Bob")).toBeLessThan(order.indexOf("Alice"));
    const total = Number(all[0].total_count);
    expect(total).toBe(all.length);
    const page1 = await search(user(client), [], 2, 0);
    const page2 = await search(user(client), [], 2, 2);
    expect(page1).toHaveLength(2);
    expect(Number(page1[0].total_count)).toBe(total);
    expect([...page1, ...page2].map((r) => r.id)).toEqual(all.slice(0, 4).map((r) => r.id));
  });

  it("clamps absurd page sizes and offsets", async () => {
    expect((await search(user(client), [], 100000, 0)).length).toBeLessThanOrEqual(48);
    expect((await search(user(client), [], -5, -5)).length).toBe(1);
  });
});

describe("team search and invitation by profile", () => {
  let team: string;

  beforeAll(async () => {
    team = ((await call(user(lead), "select public.create_team('Equipe Tags') as id")).rows[0] as { id: string }).id;
  });

  const teamSearch = (who: Who, slugs: string[] = []) =>
    call(who, "select * from public.search_developers_for_team($1, $2::text[])", [team, slugs]).then(
      (r) => r.rows as { id: string; display_name: string; invite_state: string }[],
    );
  const invite = (who: Who, profile: string | null) =>
    call(who, "select public.invite_to_team_by_profile($1, $2::uuid)", [team, profile]);
  const invited = async (who: Who, profile: string | null) =>
    ((await invite(who, profile)).rows[0] as { invite_to_team_by_profile: boolean }).invite_to_team_by_profile;
  const invitationsFor = async (dev: string) =>
    (await db.query<{ id: string; status: string }>("select id, status from public.team_invitations where team_id = $1 and invitee_id = $2 order by created_at desc", [team, dev])).rows;

  it("only the leader searches (D-79): other developers, clients and visitors are refused", async () => {
    expect((await failureOf(teamSearch(user(alice))))?.code).toBe("P0002");
    expect((await failureOf(teamSearch(user(client))))?.code).toBe("P0002");
    expect(await failureOf(call(ANON, "select * from public.search_developers_for_team($1, '{}'::text[])", [team]))).not.toBeNull();
  });

  it("shows who is a member, invited or available", async () => {
    await invite(user(lead), bob);
    const rows = await teamSearch(user(lead), ["react"]);
    const state = Object.fromEntries(rows.map((r) => [r.display_name, r.invite_state]));
    expect(state).toEqual({ Alice: "available", Bob: "invited" });
    const everyone = Object.fromEntries((await teamSearch(user(lead))).map((r) => [r.display_name, r.invite_state]));
    expect(everyone["Líder"]).toBe("member");
  });

  it("the leader invites a public developer by profile and the invitee accepts", async () => {
    expect(await invited(user(lead), alice)).toBe(true);
    const [inv] = await invitationsFor(alice);
    expect(inv.status).toBe("pending");
    await call(user(alice), "select public.respond_team_invitation($1, true)", [inv.id]);
    const members = (await db.query<{ developer_id: string }>("select developer_id from public.team_members where team_id = $1", [team])).rows.map((r) => r.developer_id);
    expect(members).toContain(alice);
    expect((await teamSearch(user(lead), ["react"])).find((r) => r.display_name === "Alice")?.invite_state).toBe("member");
  });

  it("an invitation is valid for 7 days and repeating it does not duplicate", async () => {
    expect(await invited(user(lead), bob)).toBe(true); // already pending from before: still true
    expect(await invited(user(lead), bob)).toBe(true);
    const pending = (await invitationsFor(bob)).filter((i) => i.status === "pending");
    expect(pending).toHaveLength(1);
    const { rows } = await db.query<{ days: number }>(
      "select round(extract(epoch from (expires_at - created_at)) / 86400)::int as days from public.team_invitations where team_id = $1 and invitee_id = $2 and status = 'pending'",
      [team, bob],
    );
    expect(rows[0].days).toBe(7);
  });

  it("returns false, without saying why, for a private profile, a client, the leader, a member or an unknown id (D-45)", async () => {
    const before = (await db.query("select count(*)::int as n from public.team_invitations")).rows[0];
    for (const target of [carol, client, lead, alice, "00000000-0000-0000-0000-000000000000", null]) {
      expect(await failureOf(invite(user(lead), target))).toBeNull(); // no error either
      expect(await invited(user(lead), target)).toBe(false);
    }
    expect((await db.query("select count(*)::int as n from public.team_invitations")).rows[0]).toEqual(before);
    expect(await invitationsFor(carol)).toEqual([]);
  });

  it("refuses anyone who is not the leader, a client and a visitor", async () => {
    expect((await failureOf(invite(user(alice), outsider)))?.code).toBe("P0002");
    expect((await failureOf(invite(user(client), outsider)))?.code).toBe("42501");
    expect(await failureOf(invite(ANON, outsider))).not.toBeNull();
    expect(await invitationsFor(outsider)).toEqual([]);
  });

  it("the 11th person is refused counting members and pending invitations (D-44)", async () => {
    const full = ((await call(user(lead), "select public.create_team('Equipe Cheia') as id")).rows[0] as { id: string }).id;
    const extras: string[] = [];
    for (let i = 0; i < 9; i++) {
      extras.push(await addUser(db, { email: `extra${i}@example.com`, role: "developer", name: `Extra ${i}` }));
    }
    for (const id of extras) await call(user(lead), "select public.invite_to_team_by_profile($1, $2::uuid)", [full, id]);
    const failure = await failureOf(call(user(lead), "select public.invite_to_team_by_profile($1, $2::uuid)", [full, outsider]));
    expect(failure?.code).toBe("55000");
    expect(failure?.message).toContain("team_full");
  });

  it("an expired pending invitation no longer blocks a new one", async () => {
    await db.query("update public.team_invitations set expires_at = now() - interval '1 day' where team_id = $1 and invitee_id = $2", [team, bob]);
    await invite(user(lead), bob);
    const rows = await invitationsFor(bob);
    expect(rows.filter((i) => i.status === "pending")).toHaveLength(1);
    expect(rows.filter((i) => i.status === "cancelled")).toHaveLength(1);
  });
});

describe("catalog and account cascades", () => {
  it("removing a skill from the catalog removes the tag from every profile", async () => {
    await setSkills(outsider, ["wordpress"]);
    await db.query("delete from public.skills where slug = 'wordpress'");
    expect(await tagsOf(outsider)).toEqual([]);
  });

  it("deleting a profile removes its tags", async () => {
    const temp = await addUser(db, { email: "temp@example.com", role: "developer", name: "Temp" });
    await setSkills(temp, ["react"]);
    await db.query("delete from public.profiles where id = $1", [temp]);
    const { rows } = await db.query("select count(*)::int as n from public.profile_skills where profile_id = $1", [temp]);
    expect(rows[0]).toEqual({ n: 0 });
  });
});
