import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const rpc = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, storage: { from: () => ({ upload, remove }) } }) }));
const limiterCheck = vi.fn();
vi.mock("@/features/images/server/limits", () => ({ imageUploadLimiter: { check: (key: string) => limiterCheck(key) } }));

import { removeImageAction, reviewImageAction, uploadImageAction } from "@/features/images/actions";
import { ImageUploadField } from "@/features/images/components/image-upload-field";
import { idleState } from "@/features/identity/types";

const USER = "00000000-0000-4000-8000-000000000001";
const TEAM = "00000000-0000-4000-8000-000000000002";
const IMG = "00000000-0000-4000-8000-000000000003";

const pngBytes = (w = 400, h = 400) => {
  const b = new Uint8Array(40);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};
const form = (file: BlobPart | null, name = "a.png") => {
  const data = new FormData();
  if (file !== null) data.set("file", new File([file], name, { type: "image/png" }));
  return data;
};

beforeEach(() => {
  for (const fn of [getViewer, rpc, upload, remove, limiterCheck]) fn.mockReset();
  getViewer.mockResolvedValue({ id: USER, role: "developer" });
  limiterCheck.mockResolvedValue({ allowed: true });
  upload.mockResolvedValue({ error: null });
  remove.mockResolvedValue({ error: null });
});

describe("uploadImageAction", () => {
  it("refuses visitors, unknown purposes and missing files before touching storage", async () => {
    getViewer.mockResolvedValue(null);
    expect((await uploadImageAction("photo", null, idleState, form(pngBytes()))).status).toBe("error");
    getViewer.mockResolvedValue({ id: USER, role: "developer" });
    // @ts-expect-error invalid purpose on purpose
    expect((await uploadImageAction("banner", null, idleState, form(pngBytes()))).status).toBe("error");
    expect((await uploadImageAction("photo", null, idleState, form(null))).message).toBe("Escolha um arquivo.");
    expect(upload).not.toHaveBeenCalled();
  });

  it("refuses an SVG or any non-image by its content, even named .png", async () => {
    const result = await uploadImageAction("logo", null, idleState, form('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'));
    expect(result).toEqual({ status: "error", message: "Use uma imagem JPEG, PNG ou WebP." });
    expect(upload).not.toHaveBeenCalled();
  });

  it("stops at the rate limit before storing anything", async () => {
    limiterCheck.mockResolvedValue({ allowed: false, retryAfterSeconds: 30 });
    expect((await uploadImageAction("photo", null, idleState, form(pngBytes()))).status).toBe("error");
    expect(upload).not.toHaveBeenCalled();
  });

  it("stores under the owner's prefix, registers it and deletes the replaced file", async () => {
    rpc.mockResolvedValue({ data: `p/${USER}/photo-old.png`, error: null });
    const result = await uploadImageAction("photo", null, idleState, form(pngBytes()));
    expect(result.status).toBe("success");
    const [path, , options] = upload.mock.calls[0];
    expect(path).toMatch(new RegExp(`^p/${USER}/photo-[0-9a-f-]{36}\\.png$`));
    expect(options).toMatchObject({ contentType: "image/png", upsert: false });
    expect(rpc).toHaveBeenCalledWith("register_profile_image", expect.objectContaining({ p_team: null, p_purpose: "photo", p_path: path, p_mime: "image/png" }));
    expect(remove).toHaveBeenCalledWith([`p/${USER}/photo-old.png`]);
  });

  it("uses the team prefix for a team logo", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await uploadImageAction("logo", TEAM, idleState, form(pngBytes()));
    expect(upload.mock.calls[0][0]).toMatch(new RegExp(`^t/${TEAM}/logo-`));
  });

  it("removes the new file when the database refuses it", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "forbidden" } });
    const result = await uploadImageAction("photo", null, idleState, form(pngBytes()));
    expect(result).toMatchObject({ status: "error", message: "Você não tem permissão para esta ação." });
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });

  it("reports a storage failure without registering anything", async () => {
    upload.mockResolvedValue({ error: { message: "boom" } });
    expect((await uploadImageAction("photo", null, idleState, form(pngBytes()))).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("removeImageAction", () => {
  it("removes the row and the file", async () => {
    rpc.mockResolvedValue({ data: `p/${USER}/photo-1.png`, error: null });
    expect((await removeImageAction("photo", null)).status).toBe("success");
    expect(remove).toHaveBeenCalledWith([`p/${USER}/photo-1.png`]);
  });
  it("maps a database refusal to a permission error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "forbidden" } });
    expect((await removeImageAction("logo", TEAM)).message).toBe("Você não tem permissão para esta ação.");
  });
});

describe("reviewImageAction", () => {
  const decide = (decision: string, reason = "") => {
    const data = new FormData();
    data.set("decision", decision);
    data.set("reason", reason);
    return reviewImageAction(IMG, idleState, data);
  };
  it("rejecting needs a reason and never reaches the database without one", async () => {
    expect((await decide("reject", "  ")).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("ignores an unknown decision", async () => {
    expect((await decide("maybe")).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("approves and rejects through the database function", async () => {
    rpc.mockResolvedValue({ error: null });
    expect((await decide("approve")).message).toBe("Imagem aprovada.");
    expect(rpc).toHaveBeenLastCalledWith("review_profile_image", { p_id: IMG, p_approve: true, p_reason: null });
    expect((await decide("reject", "Contém um documento.")).message).toBe("Imagem rejeitada.");
    expect(rpc).toHaveBeenLastCalledWith("review_profile_image", { p_id: IMG, p_approve: false, p_reason: "Contém um documento." });
  });
  it("explains the database errors the moderator can cause", async () => {
    rpc.mockResolvedValue({ error: { message: "invalid_state" } });
    expect((await decide("approve")).message).toBe("Esta imagem já foi revisada.");
    rpc.mockResolvedValue({ error: { message: "forbidden" } });
    expect((await decide("approve")).message).toBe("Você não tem permissão para esta ação.");
  });
});

describe("ImageUploadField", () => {
  it("offers the upload with the type and size rules, and no remove button without an image", () => {
    render(<ImageUploadField purpose="photo" />);
    expect(screen.getByRole("heading", { name: "Foto de perfil" })).toBeTruthy();
    expect(screen.getByText(/JPEG, PNG ou WebP, até 2 MB/)).toBeTruthy();
    expect(screen.getByLabelText(/Escolher foto de perfil/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remover" })).toBeNull();
  });
  it("shows the moderation status and the rejection reason", () => {
    render(<ImageUploadField purpose="logo" current={{ purpose: "logo", status: "rejected", reason: "Imagem de terceiros.", url: null }} />);
    expect(screen.getByText("Não aprovada")).toBeTruthy();
    expect(screen.getByText("Motivo: Imagem de terceiros.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remover" })).toBeTruthy();
    expect(screen.getByLabelText(/Trocar logotipo/)).toBeTruthy();
  });
  it("says a pending image waits for the moderation, and the cover allows 4 MB", () => {
    render(<ImageUploadField purpose="cover" current={{ purpose: "cover", status: "pending", reason: null, url: null }} />);
    expect(screen.getByText("Em análise pela moderação")).toBeTruthy();
    expect(screen.getByText(/até 4 MB/)).toBeTruthy();
  });
});
