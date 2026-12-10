import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionState } from "@/features/identity/types";

const setProfileSkillsAction = vi.fn<(prev: ActionState, data: FormData) => Promise<ActionState>>();
vi.mock("@/features/skills/actions", () => ({
  setProfileSkillsAction: (prev: ActionState, data: FormData) => setProfileSkillsAction(prev, data),
}));

import { SkillPicker } from "@/features/skills/components/skill-picker";
import { SkillTags } from "@/features/skills/components/skill-tags";
import type { Skill } from "@/features/skills/server/queries";

const catalog: Skill[] = [
  { id: "id-node", slug: "nodejs", name: "Node.js", category: "Back-end" },
  { id: "id-python", slug: "python", name: "Python", category: "Back-end" },
  { id: "id-react", slug: "react", name: "React", category: "Front-end" },
  { id: "id-ts", slug: "typescript", name: "TypeScript", category: "Front-end" },
  { id: "id-ds", slug: "ciencia-de-dados", name: "Ciência de dados", category: "Dados" },
];

/** A catalog of 20 skills in one category, to reach the limit of 15. */
const big: Skill[] = Array.from({ length: 20 }, (_, i) => ({
  id: `big-${i}`,
  slug: `big-${i}`,
  name: `Tecnologia ${String(i).padStart(2, "0")}`,
  category: "Geral",
}));

function typeInto(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
}

async function submit(form: HTMLElement) {
  await act(async () => {
    fireEvent.submit(form);
  });
}

const submittedIds = () => {
  const data = setProfileSkillsAction.mock.calls.at(-1)![1];
  return data.getAll("skillIds") as string[];
};

beforeEach(() => {
  vi.clearAllMocks();
  setProfileSkillsAction.mockResolvedValue({ status: "success", message: "Habilidades salvas." });
});

describe("SkillPicker", () => {
  it("groups the catalog by category with an accessible name for every control", () => {
    render(<SkillPicker catalog={catalog} initialIds={[]} />);
    expect(screen.getByRole("heading", { name: "Habilidades" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Back-end" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Front-end" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "React" })).not.toBeChecked();
    expect(screen.getByLabelText("Buscar habilidade")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar habilidades" })).toBeEnabled();
  });

  it("starts with the current tags checked and counted", () => {
    render(<SkillPicker catalog={catalog} initialIds={["id-react", "id-ts"]} />);
    expect(screen.getByRole("checkbox", { name: "React" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "TypeScript" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Python" })).not.toBeChecked();
    expect(screen.getByRole("status", { name: "" })).toHaveTextContent("2 de 15 selecionadas");
  });

  it("submits exactly the checked skills, and nothing the user did not choose", async () => {
    const { container } = render(<SkillPicker catalog={catalog} initialIds={["id-react"]} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Python" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "React" })); // uncheck
    await submit(container.querySelector("form")!);
    expect(submittedIds()).toEqual(["id-python"]);
  });

  it("can submit an empty selection to clear the tags", async () => {
    const { container } = render(<SkillPicker catalog={catalog} initialIds={["id-react"]} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "React" }));
    await submit(container.querySelector("form")!);
    expect(submittedIds()).toEqual([]);
  });

  it("filters by name and category, ignoring case and accents", async () => {
    render(<SkillPicker catalog={catalog} initialIds={[]} />);
    const search = screen.getByLabelText("Buscar habilidade");

    typeInto(search, "ciencia");
    expect(screen.getByRole("checkbox", { name: "Ciência de dados" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "React" })).not.toBeInTheDocument();

    typeInto(search, "");
    typeInto(search, "front");
    expect(screen.getByRole("checkbox", { name: "React" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Python" })).not.toBeInTheDocument();
  });

  it("keeps a selected skill when the search hides it", async () => {
    const { container } = render(<SkillPicker catalog={catalog} initialIds={["id-react"]} />);
    typeInto(screen.getByLabelText("Buscar habilidade"), "python");
    expect(screen.queryByRole("checkbox", { name: "React" })).not.toBeInTheDocument();
    await submit(container.querySelector("form")!);
    expect(submittedIds()).toEqual(["id-react"]);
  });

  it("says so when the search finds nothing", async () => {
    render(<SkillPicker catalog={catalog} initialIds={[]} />);
    typeInto(screen.getByLabelText("Buscar habilidade"), "cobol");
    expect(screen.getByText(/Nenhuma habilidade encontrada para “cobol”/)).toBeInTheDocument();
  });

  it("does not save when Enter is pressed in the search box", async () => {
    render(<SkillPicker catalog={catalog} initialIds={[]} />);
    const search = screen.getByLabelText("Buscar habilidade");
    typeInto(search, "react");
    fireEvent.keyDown(search, { key: "Enter" });
    expect(setProfileSkillsAction).not.toHaveBeenCalled();
  });

  it("blocks new choices at the limit of 15 and frees them when one is removed (D-76)", async () => {
    const initial = big.slice(0, 15).map((s) => s.id);
    render(<SkillPicker catalog={big} initialIds={initial} />);

    expect(screen.getByText(/15 de 15 selecionadas\. Limite atingido/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Tecnologia 16" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Tecnologia 00" })).toBeEnabled(); // can still uncheck

    fireEvent.click(screen.getByRole("checkbox", { name: "Tecnologia 00" }));
    expect(screen.getByText("14 de 15 selecionadas")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Tecnologia 16" })).toBeEnabled();
  });

  it("shows the server error next to the field and moves focus to the alert", async () => {
    setProfileSkillsAction.mockResolvedValue({
      status: "error",
      message: "Revise as habilidades escolhidas.",
      fieldErrors: { skillIds: ["Escolha no máximo 15 habilidades."] },
    });
    const { container } = render(<SkillPicker catalog={catalog} initialIds={[]} />);
    await submit(container.querySelector("form")!);

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((a) => a.textContent === "Revise as habilidades escolhidas.")).toBe(true);
    expect(screen.getByText("Escolha no máximo 15 habilidades.")).toBeInTheDocument();
    expect(alerts.find((a) => a.textContent === "Revise as habilidades escolhidas.")).toHaveFocus();
  });

  it("confirms a successful save with a status message", async () => {
    const { container } = render(<SkillPicker catalog={catalog} initialIds={[]} />);
    await submit(container.querySelector("form")!);
    expect(await screen.findByText("Habilidades salvas.")).toBeInTheDocument();
  });

  it("tells the user the tags are self-declared", () => {
    render(<SkillPicker catalog={catalog} initialIds={[]} />);
    expect(screen.getByText(/a Nova não as verifica/)).toBeInTheDocument();
  });
});

describe("SkillTags", () => {
  it("lists the tags of a profile", () => {
    render(<SkillTags skills={catalog.slice(0, 3)} />);
    const section = screen.getByRole("region", { name: "Habilidades" });
    expect(within(section).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Node.js", "Python", "React"]);
    expect(screen.getByText("Habilidades informadas pela própria pessoa.")).toBeInTheDocument();
  });

  it("renders nothing when the developer has no tags", () => {
    const { container } = render(<SkillTags skills={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
