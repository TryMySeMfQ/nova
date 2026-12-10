import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MessageComposer } from "@/features/chat/components/message-composer";
import { dayLabel, listTime, messageTime, sameDay } from "@/features/chat/format";

// 12:00 in Brasília (UTC-3, no daylight saving).
const NOW = new Date("2026-12-10T15:00:00Z");

describe("chat dates", () => {
  it("shows the time today, then Ontem, then the day", () => {
    expect(listTime("2026-12-10T12:30:00Z", NOW)).toBe(messageTime("2026-12-10T12:30:00Z"));
    expect(listTime("2026-12-09T20:00:00Z", NOW)).toBe("Ontem");
    expect(listTime("2026-12-01T20:00:00Z", NOW)).toMatch(/01/);
  });

  it("labels the day separators", () => {
    expect(dayLabel("2026-12-10T12:30:00Z", NOW)).toBe("Hoje");
    expect(dayLabel("2026-12-09T20:00:00Z", NOW)).toBe("Ontem");
    expect(dayLabel("2026-12-01T20:00:00Z", NOW)).toMatch(/dezembro/);
  });

  it("uses Brazil time to decide the day: 01:00 UTC is still the day before", () => {
    expect(sameDay("2026-12-10T01:00:00Z", "2026-12-09T20:00:00Z")).toBe(true);
    expect(sameDay("2026-12-10T05:00:00Z", "2026-12-09T20:00:00Z")).toBe(false);
  });
});

describe("MessageComposer", () => {
  const setup = (suggestions: string[] = []) => {
    const action = vi.fn(async () => ({ status: "success" as const, message: "Mensagem enviada." }));
    render(<MessageComposer action={action} maxLength={2000} suggestions={suggestions} />);
    return action;
  };

  it("cannot send an empty message", () => {
    setup();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
  });

  it("fills the box with a suggestion, which can then be sent", () => {
    setup(["Olá! Qual seria o prazo?"]);
    fireEvent.click(screen.getByRole("button", { name: "Olá! Qual seria o prazo?" }));
    expect(screen.getByLabelText("Sua mensagem")).toHaveValue("Olá! Qual seria o prazo?");
    expect(screen.getByRole("button", { name: "Enviar" })).toBeEnabled();
  });

  it("Enter sends and clears the box; Shift+Enter does not send", async () => {
    const action = setup();
    const box = screen.getByLabelText("Sua mensagem");
    fireEvent.change(box, { target: { value: "Oi, tudo bem?" } });
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(action).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByText("Mensagem enviada.")).toBeInTheDocument();
    expect(action).toHaveBeenCalledTimes(1);
    expect(box).toHaveValue("");
  });
});
