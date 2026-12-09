import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Avatar } from "@/components/layout/avatar";
import { nextFrameFor } from "@/features/gamification/avatar-options";
import { AvatarPicker } from "@/features/gamification/components/avatar-picker";

vi.mock("@/features/gamification/actions", () => ({
  updateAvatarAction: vi.fn(async () => ({ status: "idle" })),
}));

const picker = (
  unlocks = { colors: ["aurora", "mar"], frames: ["anel"] },
  current: { color: string | null; frame: string | null } = { color: null, frame: null },
) =>
  render(<AvatarPicker name="Ana Souza" current={current} unlocks={unlocks} />);

describe("AvatarPicker", () => {
  it("disables what is locked and says how to unlock it", () => {
    picker();
    expect(screen.getByRole("radio", { name: /Ouro/ })).toBeDisabled();
    expect(screen.getByText("Ganhe a medalha “Cinco estrelas”")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Coroa/ })).toBeDisabled();
    expect(screen.getByText("Chegue ao nível 5")).toBeInTheDocument();
  });

  it("lets the developer pick what is unlocked, and always offers no frame and the default color", () => {
    picker();
    expect(screen.getByRole("radio", { name: /Mar/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /Anel/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /Sem moldura/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Padrão/ })).toBeChecked();
  });

  it("starts on the saved choice", () => {
    picker({ colors: ["aurora", "mar", "ouro"], frames: ["anel", "duplo"] }, { color: "ouro", frame: "duplo" });
    expect(screen.getByRole("radio", { name: /Ouro/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Duplo/ })).toBeChecked();
  });
});

describe("Avatar", () => {
  it("shows the initials and stays hidden from screen readers", () => {
    const { container } = render(<Avatar name="Ana Souza" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveTextContent("AS");
  });

  it("marks the top frame with a star", () => {
    const { container } = render(<Avatar name="Ana Souza" frame="coroa" />);
    expect(container).toHaveTextContent("★");
  });
});

describe("nextFrameFor", () => {
  it("is the first frame still locked, or nothing when all are open", () => {
    expect(nextFrameFor(["anel"])?.code).toBe("duplo");
    expect(nextFrameFor(["anel", "duplo", "brilho", "coroa"])).toBeUndefined();
  });
});
