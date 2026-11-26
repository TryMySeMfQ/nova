import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

describe("Button", () => {
  it("is exposed as a button with its accessible name", () => {
    render(<Button>Enviar proposta</Button>);
    expect(screen.getByRole("button", { name: "Enviar proposta" })).toBeInTheDocument();
  });

  it("can receive keyboard focus", () => {
    render(<Button>Salvar</Button>);
    const button = screen.getByRole("button", { name: "Salvar" });
    button.focus();
    expect(button).toHaveFocus();
  });

  it("is disabled and not focusable when disabled", () => {
    render(<Button disabled>Salvar</Button>);
    const button = screen.getByRole("button", { name: "Salvar" });
    expect(button).toBeDisabled();
    button.focus();
    expect(button).not.toHaveFocus();
  });
});

describe("Input with Label", () => {
  it("associates the label with the field", () => {
    render(
      <>
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" />
      </>,
    );
    expect(screen.getByLabelText("E-mail")).toBeInTheDocument();
  });

  it("supports the invalid state for assistive technology", () => {
    render(
      <>
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" aria-invalid="true" />
      </>,
    );
    expect(screen.getByLabelText("E-mail")).toBeInvalid();
  });
});

describe("Card", () => {
  it("renders its content", () => {
    render(
      <Card>
        <CardTitle>Projeto</CardTitle>
        <CardContent>Descrição</CardContent>
      </Card>,
    );
    expect(screen.getByText("Projeto")).toBeInTheDocument();
    expect(screen.getByText("Descrição")).toBeInTheDocument();
  });
});
