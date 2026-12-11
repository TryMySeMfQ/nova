import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/identity/actions", () => ({ updateProfileAction: vi.fn() }));

import { ProfessionalSummary } from "@/features/identity/components/professional-summary";
import { ProfileForm } from "@/features/identity/components/profile-form";

const empty = {
  headline: "",
  specialty: "",
  experienceLevel: "",
  location: "",
  languages: "",
  availability: "",
  workMode: "",
  linkedinUrl: "",
  websiteUrl: "",
};
const base = { displayName: "Ana", bio: "", isPublic: true, githubUrl: "" };

describe("ProfileForm professional fields", () => {
  it("labels every field and offers 'not informed' on the lists", () => {
    render(<ProfileForm role="developer" initial={{ ...base, professional: empty }} />);
    for (const label of ["Título profissional", "Especialidade", "Experiência", "Disponibilidade", "Preferência de trabalho", "Localização", "Idiomas", "LinkedIn", "Site pessoal"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Experiência")).toHaveValue("");
    expect(screen.getByRole("option", { name: "Sênior" })).toBeInTheDocument();
  });

  it("is not shown to a client nor when the values could not be read", () => {
    const { unmount } = render(<ProfileForm role="client" initial={{ ...base, isPublic: false, professional: empty }} />);
    expect(screen.queryByLabelText("Título profissional")).toBeNull();
    unmount();
    render(<ProfileForm role="developer" initial={base} />);
    expect(screen.queryByLabelText("Título profissional")).toBeNull();
  });

  it("repopulates saved values", () => {
    render(<ProfileForm role="developer" initial={{ ...base, professional: { ...empty, headline: "Dev", experienceLevel: "mid" } }} />);
    expect(screen.getByLabelText("Título profissional")).toHaveValue("Dev");
    expect(screen.getByLabelText("Experiência")).toHaveValue("mid");
  });
});

describe("ProfessionalSummary", () => {
  it("renders nothing when nothing was informed", () => {
    const { container } = render(
      <ProfessionalSummary profile={{ headline: null, specialty: null, experience_level: null, location: null, languages: null, availability: null, work_mode: null, linkedin_url: null, website_url: null }} />,
    );
    expect(container).toBeEmptyDOMElement();
    const none = render(<ProfessionalSummary profile={null} />);
    expect(none.container).toBeEmptyDOMElement();
  });

  it("shows the level as self-declared and opens links in a new tab safely", () => {
    render(
      <ProfessionalSummary
        profile={{ headline: "Dev front-end", specialty: null, experience_level: "senior", location: "Salvador", languages: ["Português", "Inglês"], availability: "available", work_mode: "hybrid", linkedin_url: "https://www.linkedin.com/in/ana-souza", website_url: null }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Dev front-end" })).toBeInTheDocument();
    expect(screen.getByText("Experiência (autodeclarada)")).toBeInTheDocument();
    expect(screen.getByText("Sênior")).toBeInTheDocument();
    expect(screen.getByText("Português, Inglês")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /LinkedIn/ });
    expect(link).toHaveAttribute("href", "https://www.linkedin.com/in/ana-souza");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.queryByRole("link", { name: /Site/ })).toBeNull();
  });
});
