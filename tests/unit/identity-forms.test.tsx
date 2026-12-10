import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionState } from "@/features/identity/types";

const signUpAction = vi.fn<(prev: ActionState, data: FormData) => Promise<ActionState>>();
const signInAction = vi.fn<(prev: ActionState, data: FormData) => Promise<ActionState>>();
const updateProfileAction = vi.fn<(prev: ActionState, data: FormData) => Promise<ActionState>>();

vi.mock("@/features/identity/actions", () => ({
  signUpAction: (prev: ActionState, data: FormData) => signUpAction(prev, data),
  signInAction: (prev: ActionState, data: FormData) => signInAction(prev, data),
  updateProfileAction: (prev: ActionState, data: FormData) => updateProfileAction(prev, data),
  requestPasswordResetAction: vi.fn(),
  updatePasswordAction: vi.fn(),
}));

import { ProfileForm } from "@/features/identity/components/profile-form";
import { SignInForm } from "@/features/identity/components/sign-in-form";
import { SignUpForm } from "@/features/identity/components/sign-up-form";

async function submit(form: HTMLElement) {
  await act(async () => {
    fireEvent.submit(form);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("SignUpForm accessibility", () => {
  it("gives every control an accessible name", () => {
    render(<SignUpForm />);
    expect(screen.getByLabelText("Nome de exibição")).toBeInTheDocument();
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
    expect(screen.getByRole("radiogroup", { name: "Como você vai usar a Nova?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Sou desenvolvedor/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Sou contratante/ })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Declaro ter 18 anos ou mais." })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Li e aceito os/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Criar conta" })).toBeEnabled();
  });

  it("uses the right autocomplete hints for password managers", () => {
    render(<SignUpForm />);
    expect(screen.getByLabelText("Senha")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("E-mail")).toHaveAttribute("autocomplete", "email");
  });

  it("links each field error to its field and moves focus to the alert", async () => {
    signUpAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: {
        email: ["Informe um e-mail válido."],
        ageDeclared: ["Você precisa declarar ter 18 anos ou mais."],
      },
      values: { displayName: "Ana", email: "x", role: "developer" },
    });
    const { container } = render(<SignUpForm />);
    await submit(container.querySelector("form")!);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Revise os campos destacados.");
    expect(alert).toHaveFocus();

    const email = screen.getByLabelText("E-mail");
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription("Informe um e-mail válido.");

    const age = screen.getByRole("checkbox", { name: "Declaro ter 18 anos ou mais." });
    expect(age).toHaveAttribute("aria-invalid", "true");
    expect(age).toHaveAccessibleDescription("Você precisa declarar ter 18 anos ou mais.");
  });

  it("keeps non-sensitive values after an error and never repopulates the password", async () => {
    signUpAction.mockResolvedValue({
      status: "error",
      message: "Revise os campos destacados.",
      fieldErrors: { password: ["Use pelo menos 10 caracteres."] },
      values: { displayName: "Ana Souza", email: "ana@example.com", role: "client" },
    });
    const { container } = render(<SignUpForm />);
    await submit(container.querySelector("form")!);
    await screen.findByRole("alert");

    expect(screen.getByLabelText("Nome de exibição")).toHaveValue("Ana Souza");
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@example.com");
    expect(screen.getByLabelText("Senha")).toHaveValue("");
  });

  it("announces success politely and hides the form", async () => {
    signUpAction.mockResolvedValue({ status: "success", message: "Enviamos um link de confirmação." });
    const { container } = render(<SignUpForm />);
    await submit(container.querySelector("form")!);

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Enviamos um link de confirmação.");
    expect(screen.queryByRole("button", { name: "Criar conta" })).not.toBeInTheDocument();
  });
});

describe("SignInForm", () => {
  it("renders labelled fields and a recovery link", () => {
    render(<SignInForm />);
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" })).toHaveAttribute("href", "/recuperar-senha");
  });

  it("carries the sanitized next path as a hidden field", () => {
    const { container } = render(<SignInForm next="/perfil" />);
    expect(container.querySelector('input[name="next"]')).toHaveValue("/perfil");
  });

  it("shows the generic credentials error in an alert", async () => {
    signInAction.mockResolvedValue({ status: "error", message: "E-mail ou senha incorretos." });
    const { container } = render(<SignInForm />);
    await submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
  });
});

describe("ProfileForm", () => {
  const initial = { displayName: "Ana", bio: "Oi", isPublic: true, githubUrl: "https://github.com/ana" };

  it("offers the public-profile switch to developers", () => {
    render(<ProfileForm role="developer" initial={initial} />);
    const toggle = screen.getByRole("checkbox", { name: "Perfil público" });
    expect(toggle).toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/qualquer pessoa com o link/);
  });

  it("lets companies opt in to a public profile, off by default, and says what stays private (D-85)", () => {
    render(<ProfileForm role="client" initial={{ ...initial, isPublic: false }} />);
    const toggle = screen.getByRole("checkbox", { name: "Perfil público" });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(/responsáveis e o e-mail de login nunca aparecem/);
  });

  it("pre-fills the stored values and limits the bio length", () => {
    render(<ProfileForm role="developer" initial={initial} />);
    expect(screen.getByLabelText("Nome de exibição")).toHaveValue("Ana");
    expect(screen.getByLabelText("Bio")).toHaveValue("Oi");
    expect(screen.getByLabelText("Bio")).toHaveAttribute("maxlength", "500");
  });

  it("offers the GitHub field to developers only, pre-filled", () => {
    const { unmount } = render(<ProfileForm role="developer" initial={initial} />);
    expect(screen.getByLabelText("GitHub")).toHaveValue("https://github.com/ana");
    unmount();
    render(<ProfileForm role="client" initial={{ ...initial, isPublic: false }} />);
    expect(screen.queryByLabelText("GitHub")).not.toBeInTheDocument();
  });

  it("confirms a saved profile with a status message", async () => {
    updateProfileAction.mockResolvedValue({ status: "success", message: "Perfil salvo." });
    const { container } = render(<ProfileForm role="developer" initial={initial} />);
    await submit(container.querySelector("form")!);
    expect(await screen.findByRole("status")).toHaveTextContent("Perfil salvo.");
  });
});
