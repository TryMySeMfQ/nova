import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccountMenu } from "@/components/layout/account-menu";

describe("AccountMenu", () => {
  it("keeps the menu open when 'Sair' is chosen, so its form is submitted", async () => {
    // Regression: the item used to close the menu on select. Closing unmounts the <form> before the
    // browser submits it (confirmed in Chromium), so "Sair" did nothing and the user stayed signed in.
    // The action is a server action that redirects, so the page leaves anyway.
    const signOut = vi.fn(async () => {});
    render(<AccountMenu name="Ana Souza" color={null} frame={null} email="ana@example.com" signOut={signOut} />);

    fireEvent.keyDown(screen.getByRole("button", { name: /Menu da conta de Ana Souza/ }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Sair" }));

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("menuitem", { name: "Sair" })).toBeInTheDocument();
  });
});
