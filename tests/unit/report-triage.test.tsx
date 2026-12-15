import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getViewer = vi.fn();
vi.mock("@/features/identity/server/viewer", () => ({ getViewer: () => getViewer() }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { setReportTriageAction } from "@/features/reports/actions";
import { ReportStatusBadges } from "@/features/reports/components/report-status";
import { TriageControls } from "@/features/reports/components/triage-controls";
import {
  REPORT_TRIAGE_LABEL,
  REPORT_TRIAGES,
  compareForQueue,
  isUrgentReport,
  reportStatusLabel,
  triageSchema,
} from "@/features/reports/schemas";

// Issue #16, D-111: intermediate report statuses (informational) and urgent cases (derived from the reason).

const REPORT = "00000000-0000-4000-8000-000000000001";
const report = (over: Partial<Parameters<typeof compareForQueue>[0]> = {}) => ({
  status: "open" as const,
  reason: "spam" as const,
  created_at: "2026-12-01T10:00:00Z",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  getViewer.mockResolvedValue({ id: "mod", role: "client", staffRole: "moderator", aal: "aal2" });
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("urgent cases are derived from the reason", () => {
  it("only an OPEN report about a scam or fraud is urgent", () => {
    expect(isUrgentReport(report({ reason: "fraud" }))).toBe(true);
    for (const reason of ["spam", "abuse", "inappropriate", "other"] as const) {
      expect(isUrgentReport(report({ reason }))).toBe(false);
    }
    expect(isUrgentReport(report({ reason: "fraud", status: "resolved" }))).toBe(false);
    expect(isUrgentReport(report({ reason: "fraud", status: "dismissed" }))).toBe(false);
  });

  it("the queue lists urgent first, then the oldest first", () => {
    const old = report({ created_at: "2026-11-01T00:00:00Z" });
    const recent = report({ created_at: "2026-12-10T00:00:00Z" });
    const urgentRecent = report({ reason: "fraud", created_at: "2026-12-12T00:00:00Z" });
    const urgentOld = report({ reason: "fraud", created_at: "2026-12-02T00:00:00Z" });
    const sorted = [recent, urgentRecent, old, urgentOld].sort(compareForQueue);
    expect(sorted).toEqual([urgentOld, urgentRecent, old, recent]);
  });
});

describe("status labels", () => {
  it("an open report shows its triage, otherwise 'Pendente'", () => {
    expect(reportStatusLabel({ status: "open", triage: null })).toBe("Pendente");
    expect(reportStatusLabel({ status: "open", triage: "in_review" })).toBe("Em análise");
    expect(reportStatusLabel({ status: "open", triage: "awaiting_info" })).toBe("Aguardando informações");
    expect(reportStatusLabel({ status: "open", triage: "forwarded" })).toBe("Encaminhada");
  });
  it("a decided report shows the D-51 status, even if it kept a triage", () => {
    expect(reportStatusLabel({ status: "resolved", triage: "in_review" })).toBe("Resolvida");
    expect(reportStatusLabel({ status: "dismissed", triage: null })).toBe("Arquivada");
  });
  it("has a label for every triage status", () => {
    for (const value of REPORT_TRIAGES) expect(REPORT_TRIAGE_LABEL[value]).toBeTruthy();
  });
});

describe("ReportStatusBadges", () => {
  it("tags an urgent open report with text, next to its status", () => {
    render(<ReportStatusBadges status="open" reason="fraud" triage="in_review" />);
    expect(screen.getByText("Urgente")).toBeInTheDocument();
    expect(screen.getByText("Em análise")).toBeInTheDocument();
  });
  it("shows no urgent tag for other reasons or for a decided report", () => {
    const { rerender } = render(<ReportStatusBadges status="open" reason="spam" triage={null} />);
    expect(screen.queryByText("Urgente")).toBeNull();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
    rerender(<ReportStatusBadges status="resolved" reason="fraud" triage={null} />);
    expect(screen.queryByText("Urgente")).toBeNull();
    expect(screen.getByText("Resolvida")).toBeInTheDocument();
  });
});

describe("TriageControls", () => {
  it("marks the current situation and offers the other three, each with a clear name", () => {
    render(<TriageControls reportId={REPORT} current="in_review" />);
    expect(screen.getByText("Em análise (atual)")).toBeInTheDocument();
    for (const label of ["Pendente", "Aguardando informações", "Encaminhada"]) {
      expect(screen.getByRole("button", { name: `Mudar a situação para ${label}` })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /Em análise/ })).toBeNull();
  });
  it("says it does not close the report nor tell the reporter", () => {
    render(<TriageControls reportId={REPORT} current={null} />);
    const section = screen.getByRole("region", { name: "Situação da análise" });
    expect(within(section).getByText(/não encerra a denúncia, não avisa quem denunciou/)).toBeInTheDocument();
    expect(within(section).getByText("Pendente (atual)")).toBeInTheDocument();
  });
});

describe("triageSchema and setReportTriageAction", () => {
  it("accepts the three statuses and null, nothing else", () => {
    for (const value of [...REPORT_TRIAGES, null]) expect(triageSchema.safeParse(value).success).toBe(true);
    for (const value of ["urgent", "open", "", "Em análise"]) expect(triageSchema.safeParse(value).success).toBe(false);
  });

  it("calls the database function with the id and the status", async () => {
    const result = await setReportTriageAction(REPORT, "awaiting_info");
    expect(result.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("set_report_triage", { p_id: REPORT, p_triage: "awaiting_info" });
    expect(revalidatePath).toHaveBeenCalled();
  });
  it("sends null to go back to 'Pendente'", async () => {
    await setReportTriageAction(REPORT, null);
    expect(rpc).toHaveBeenCalledWith("set_report_triage", { p_id: REPORT, p_triage: null });
  });
  it("refuses without a 2FA staff session, before touching the database", async () => {
    for (const viewer of [
      null,
      { id: "u", role: "developer", staffRole: null, aal: "aal1" },
      { id: "m", role: "client", staffRole: "moderator", aal: "aal1" },
    ]) {
      getViewer.mockResolvedValue(viewer);
      expect((await setReportTriageAction(REPORT, "in_review")).status).toBe("error");
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("refuses a bad id or an unknown status", async () => {
    expect((await setReportTriageAction("not-an-id", "in_review")).status).toBe("error");
    expect((await setReportTriageAction(REPORT, "urgent")).status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
  it("turns a database error into a safe message", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "invalid_state", code: "55000" } });
    const result = await setReportTriageAction(REPORT, "forwarded");
    expect(result).toMatchObject({ status: "error", message: "Esta ação não está disponível no estado atual." });
  });
});
