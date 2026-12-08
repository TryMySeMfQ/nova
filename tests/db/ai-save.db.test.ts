// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { addUser, as, type Db, failureOf, newDb, user } from "./harness";

/**
 * The database calls the assistant's `save_project_draft` makes (features/ai/server/draft-writer.ts),
 * with the signed-in user's session: create_project, set_project_modality and the duplicate check.
 * Proves RLS and the client role apply to the AI path and that it can only produce a DRAFT.
 */
let db: Db;
let client: string;
let otherClient: string;
let developer: string;

type Who = Parameters<typeof as>[1];
const ANON: Who = { role: "anon" };

beforeAll(async () => {
  db = await newDb();
  client = await addUser(db, { email: "c@example.com", role: "client", name: "Contratante" });
  otherClient = await addUser(db, { email: "c2@example.com", role: "client", name: "Outro Contratante" });
  developer = await addUser(db, { email: "d@example.com", role: "developer", name: "Dev" });
}, 60_000);

const createDraft = (who: Who, title: string) =>
  as(db, who, async (d) => {
    const { rows } = await d.query<{ id: string }>(
      "select public.create_project($1::text,$2::text,$3::int,$4::int,$5::text,$6::int) as id",
      [title, "Aplicativo para pequenos restaurantes receberem pedidos online.", 500000, 1000000, null, 1],
    );
    return rows[0].id;
  });

const call = (who: Who, sql: string, params: unknown[] = []) => as(db, who, (d) => d.query(sql, params));

describe("assistant save path (create_project with the user's session)", () => {
  it("creates only a draft owned by the signed-in client", async () => {
    const id = await createDraft(user(client), "Delivery para restaurantes");
    const { rows } = await db.query<{ status: string; owner_id: string }>(
      "select status, owner_id from public.projects where id = $1",
      [id],
    );
    expect(rows[0]).toEqual({ status: "draft", owner_id: client });
  });

  it("refuses developers and visitors", async () => {
    expect(await failureOf(createDraft(user(developer), "Projeto de desenvolvedor"))).not.toBeNull();
    expect(await failureOf(createDraft(ANON, "Projeto de visitante"))).not.toBeNull();
  });

  it("keeps the draft invisible to visitors, developers and other clients", async () => {
    const id = await createDraft(user(client), "Rascunho privado do contratante");
    for (const who of [ANON, user(developer), user(otherClient)]) {
      const { rows } = await call(who, "select id from public.projects where id = $1", [id]);
      expect(rows).toHaveLength(0);
    }
    const own = await call(user(client), "select id from public.projects where id = $1", [id]);
    expect(own.rows).toHaveLength(1);
  });

  it("cannot be turned into a published project by the owner through the API", async () => {
    const id = await createDraft(user(client), "Tentativa de publicar direto");
    const failure = await failureOf(
      call(user(client), "update public.projects set status = 'published' where id = $1", [id]),
    );
    const { rows } = await db.query<{ status: string }>("select status from public.projects where id = $1", [id]);
    // Either the statement is refused, or it touched no row: the status never becomes published.
    expect(failure !== null || rows[0].status === "draft").toBe(true);
    expect(rows[0].status).toBe("draft");
  });

  it("lets only the owner set the modality of the draft", async () => {
    const id = await createDraft(user(client), "Projeto para uma equipe");
    expect(await failureOf(call(user(otherClient), "select public.set_project_modality($1, 'team')", [id]))).not.toBeNull();
    expect(await failureOf(call(user(client), "select public.set_project_modality($1, 'team')", [id]))).toBeNull();
    const { rows } = await db.query<{ modality: string }>(
      "select modality from public.projects where id = $1",
      [id],
    );
    expect(rows[0].modality).toBe("team");
  });

  it("sees a recent duplicate only among its own drafts (the writer's check)", async () => {
    const title = "Titulo repetido do assistente";
    await createDraft(user(client), title);
    const duplicateQuery =
      "select id from public.projects where owner_id = $1 and status = 'draft' and title = $2 and created_at >= now() - interval '10 minutes'";
    expect((await call(user(client), duplicateQuery, [client, title])).rows).toHaveLength(1);
    expect((await call(user(otherClient), duplicateQuery, [client, title])).rows).toHaveLength(0);
  });
});
