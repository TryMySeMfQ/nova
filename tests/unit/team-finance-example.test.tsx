import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TeamFinanceExample } from "@/features/teams/components/team-finance-example";

// Issue #11 / D-95: the finance page of a team is ONE illustrative page, labelled "Exemplo", with no
// data from the database and nothing that looks like a real transaction.

const BRL = (value: string) => new RegExp(`R\\$\\s*${value}`);

describe("TeamFinanceExample (D-95)", () => {
  it("says up front that it is an example and that Nova does not process payments", () => {
    render(<TeamFinanceExample />);
    const note = screen.getByRole("note");
    expect(within(note).getByText("Exemplo")).toBeTruthy();
    expect(note.textContent).toMatch(/ilustração/i);
    expect(note.textContent).toMatch(/não processa pagamentos/i);
  });

  it("labels every section of the spec 2.9 view as an example", () => {
    render(<TeamFinanceExample />);
    const headings = ["Valor contratado por projeto", "Valor previsto por integrante", "Pendências", "Histórico de pagamento"];
    for (const name of headings) {
      const heading = screen.getByRole("heading", { name: new RegExp(name) });
      expect(within(heading).getByText("Exemplo")).toBeTruthy();
    }
  });

  it("offers nothing to act on: no button, link, form or field", () => {
    const { container } = render(<TeamFinanceExample />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(container.querySelector("form, input, textarea, select")).toBeNull();
  });

  it("uses made-up people, never real names", () => {
    render(<TeamFinanceExample />);
    expect(screen.getByRole("rowheader", { name: "Integrante A" })).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Integrante C" })).toBeTruthy();
  });

  it("has consistent numbers: the split adds up to 100% and to the contracted value", () => {
    render(<TeamFinanceExample />);
    expect(screen.getAllByText(BRL("12\\.000,00")).length).toBeGreaterThan(0);
    const split = screen.getByRole("table", { name: /divisão do valor/i });
    const shares = within(split)
      .getAllByText(/^\d+%$/)
      .map((cell) => Number.parseInt(cell.textContent ?? "0", 10));
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
    for (const value of ["4\\.800,00", "4\\.200,00", "3\\.000,00"]) {
      expect(within(split).getByText(BRL(value))).toBeTruthy();
    }
    const history = screen.getByRole("table", { name: /histórico/i });
    const amounts = within(history)
      .getAllByText(/R\$/)
      .map((cell) => Number.parseFloat((cell.textContent ?? "").replace(/[^\d,]/g, "").replace(",", ".")));
    expect(amounts.reduce((a, b) => a + b, 0)).toBe(12000);
  });

  it("gives every table a caption and header cells for screen readers", () => {
    const { container } = render(<TeamFinanceExample />);
    const tables = container.querySelectorAll("table");
    expect(tables).toHaveLength(3);
    for (const table of tables) {
      expect(table.querySelector("caption")).not.toBeNull();
      expect(table.querySelectorAll("thead th[scope='col']").length).toBeGreaterThan(0);
    }
  });
});
