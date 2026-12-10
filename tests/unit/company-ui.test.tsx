import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/identity/actions", () => ({ updateProfileAction: vi.fn() }));

import { CompanySummary } from "@/features/identity/components/company-summary";
import { ProfileForm } from "@/features/identity/components/profile-form";

const company = {
  sector: "",
  foundedYear: "",
  companySize: "",
  location: "",
  websiteUrl: "",
  linkedinUrl: "",
  contactEmail: "",
  contactPhone: "",
  contactPublic: false,
};
const base = { displayName: "Empresa X", bio: "", isPublic: false, githubUrl: "" };

describe("ProfileForm company section", () => {
  it("labels every field and keeps the contact private by default", () => {
    render(<ProfileForm role="client" initial={{ ...base, company }} />);
    for (const label of ["Setor de atuação", "Ano de fundação", "Tamanho da empresa", "Localização", "Site oficial", "LinkedIn da empresa", "E-mail comercial", "Telefone comercial"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole("checkbox", { name: "Mostrar o contato no perfil público" })).not.toBeChecked();
    expect(screen.getByRole("option", { name: "Mais de 1000 pessoas" })).toBeInTheDocument();
  });

  it("is not shown to developers, nor when the values could not be read", () => {
    const { unmount } = render(<ProfileForm role="developer" initial={{ ...base, company }} />);
    expect(screen.queryByLabelText("Setor de atuação")).toBeNull();
    unmount();
    render(<ProfileForm role="client" initial={base} />);
    expect(screen.queryByLabelText("Setor de atuação")).toBeNull();
  });

  it("repopulates saved values and the published-contact choice", () => {
    render(<ProfileForm role="client" initial={{ ...base, company: { ...company, sector: "Logística", companySize: "11-50", contactPublic: true } }} />);
    expect(screen.getByLabelText("Setor de atuação")).toHaveValue("Logística");
    expect(screen.getByLabelText("Tamanho da empresa")).toHaveValue("11-50");
    expect(screen.getByRole("checkbox", { name: "Mostrar o contato no perfil público" })).toBeChecked();
  });
});

describe("CompanySummary", () => {
  it("shows counters, facts, links and the public contact", () => {
    render(
      <CompanySummary
        profile={{ sector: "Logística", founded_year: 2012, company_size: "11-50", location: "Salvador", website_url: "https://x.example.com", linkedin_url: "https://www.linkedin.com/company/empresa-x" }}
        contact={{ email: "contato@x.com", phone: "+55 71 3000-0000", is_public: true }}
        stats={{ published_projects: 1, completed_projects: 3 }}
      />,
    );
    expect(screen.getByText("projeto publicado")).toBeInTheDocument();
    expect(screen.getByText("projetos concluídos na Nova")).toBeInTheDocument();
    expect(screen.getByText("11 a 50 pessoas")).toBeInTheDocument();
    const linkedin = screen.getByRole("link", { name: /LinkedIn da empresa/ });
    expect(linkedin).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "contato@x.com" })).toHaveAttribute("href", "mailto:contato@x.com");
    expect(screen.getByRole("link", { name: "+55 71 3000-0000" })).toHaveAttribute("href", "tel:+557130000000");
  });

  it("shows no contact block when the company did not publish it", () => {
    render(<CompanySummary profile={null} contact={null} stats={null} />);
    expect(screen.queryByRole("heading", { name: "Contato comercial" })).toBeNull();
    render(<CompanySummary profile={null} contact={undefined} stats={null} />);
    expect(screen.queryByRole("heading", { name: "Contato comercial" })).toBeNull();
  });
});
