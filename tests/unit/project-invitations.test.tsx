import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { cancelProjectInvitationAction, inviteToProjectAction, respondToProjectInvitationAction } from "@/features/marketplace/actions";
import { InviteToProjectForm } from "@/features/marketplace/components/invite-to-project-form";

const PROJECT = "00000000-0000-4000-8000-000000000001";
const TARGET = "00000000-0000-4000-8000-000000000002";
const idle = { status: "idle" as const };
const form = (entries: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
};

beforeEach(() => {
  vi.clearAllMocks();
  getViewer.mockResolvedValue({ id: "c", role: "client" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("inviteToProjectAction", () => {
  it("sends the invitation through the database function and says it is not a contract", async () => {
    const result = await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT, message: " Oi, equipe " }));
    expect(rpc).toHaveBeenCalledWith("invite_to_project", { p_project: PROJECT, p_kind: "team", p_target: TARGET, p_message: "Oi, equipe" });
    expect(result.status).toBe("success");
    expect(revalidatePath).toHaveBeenCalledWith(`/meus-projetos/${PROJECT}`);
  });

  it("sends no message when blank", async () => {
    await inviteToProjectAction("developer", TARGET, idle, form({ projectId: PROJECT, message: "  " }));
    expect(rpc.mock.calls[0][1].p_message).toBeNull();
  });

  it("refuses developers and visitors, bad ids, no project and bad messages without calling the database", async () => {
    getViewer.mockResolvedValue({ id: "d", role: "developer" });
    expect((await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT }))).status).toBe("error");
    getViewer.mockResolvedValue(null);
    expect((await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT }))).status).toBe("error");
    getViewer.mockResolvedValue({ id: "c", role: "client" });
    expect((await inviteToProjectAction("team", "x", idle, form({ projectId: PROJECT }))).status).toBe("error");
    expect((await inviteToProjectAction("company" as "team", TARGET, idle, form({ projectId: PROJECT }))).status).toBe("error");
    expect((await inviteToProjectAction("team", TARGET, idle, form({}))).message).toBe("Escolha um projeto.");
    const tooLong = await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT, message: "x".repeat(501) }));
    expect(tooLong.status).toBe("error");
    expect(tooLong.values?.message).toHaveLength(501); // what was typed is kept
    expect(rpc).not.toHaveBeenCalled();
  });

  it("explains a repeated invitation and the limit with safe messages", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "already_invited", code: "23505" } });
    expect((await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT }))).message).toMatch(/já convidou/);
    rpc.mockResolvedValue({ data: null, error: { message: "too_many_invitations", code: "54000" } });
    expect((await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT }))).message).toMatch(/20 convites/);
    rpc.mockResolvedValue({ data: null, error: { message: 'relation "x" does not exist' } });
    expect((await inviteToProjectAction("team", TARGET, idle, form({ projectId: PROJECT }))).message).not.toMatch(/relation/);
  });
});

describe("respondToProjectInvitationAction and cancelProjectInvitationAction", () => {
  it("lets a developer accept or decline, saying accepting is not a proposal", async () => {
    getViewer.mockResolvedValue({ id: "d", role: "developer" });
    const accepted = await respondToProjectInvitationAction(PROJECT, true);
    expect(rpc).toHaveBeenCalledWith("respond_to_project_invitation", { p_id: PROJECT, p_accept: true });
    expect(accepted.message).toMatch(/pode enviar uma proposta/);
    expect((await respondToProjectInvitationAction(PROJECT, false)).message).toBe("Convite recusado.");
  });

  it("refuses companies, visitors and bad ids", async () => {
    expect((await respondToProjectInvitationAction(PROJECT, true)).status).toBe("error"); // a client
    getViewer.mockResolvedValue({ id: "d", role: "developer" });
    expect((await respondToProjectInvitationAction("x", true)).status).toBe("error");
    getViewer.mockResolvedValue(null);
    expect((await respondToProjectInvitationAction(PROJECT, true)).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("lets only a company cancel", async () => {
    expect((await cancelProjectInvitationAction(PROJECT)).message).toBe("Convite cancelado.");
    expect(rpc).toHaveBeenCalledWith("cancel_project_invitation", { p_id: PROJECT });
    getViewer.mockResolvedValue({ id: "d", role: "developer" });
    expect((await cancelProjectInvitationAction(PROJECT)).status).toBe("error");
  });
});

describe("InviteToProjectForm", () => {
  it("asks for a project and an optional message, naming the target for screen readers", () => {
    render(<InviteToProjectForm action={vi.fn()} projects={[{ id: PROJECT, title: "Aplicativo" }]} targetName="Ana" idPrefix="i1" />);
    expect(screen.getByText("Convidar para projeto")).toBeInTheDocument();
    expect(screen.getByText(": Ana")).toHaveClass("sr-only");
    expect(screen.getByLabelText("Projeto")).toHaveAttribute("name", "projectId");
    expect(screen.getByLabelText("Mensagem (opcional)")).toHaveAttribute("name", "message");
    expect(screen.getByRole("option", { name: "Aplicativo" })).toBeInTheDocument();
  });

  it("says a project must be published first when there is none", () => {
    render(<InviteToProjectForm action={vi.fn()} projects={[]} targetName="Ana" idPrefix="i2" />);
    expect(screen.getByText("Publique um projeto para poder convidar.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar convite" })).toBeNull();
  });
});
