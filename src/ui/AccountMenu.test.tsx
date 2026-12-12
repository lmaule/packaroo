import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { AccountMenu } from "./AccountMenu";
import type { SyncState } from "../sync/useSync";

const base: SyncState = {
  configured: true, email: null, status: "off", error: null, client: null, userId: null,
  signIn: vi.fn(async () => {}), signUp: vi.fn(async () => {}), signOut: vi.fn(async () => {}), syncNow: vi.fn(), flush: vi.fn(async () => {}),
};

describe("AccountMenu", () => {
  it("renders nothing when the build has no cloud settings", () => {
    const { container } = render(<AccountMenu sync={{ ...base, configured: false }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("signs in with the typed credentials", async () => {
    const user = userEvent.setup();
    const signIn = vi.fn(async () => {});
    render(<AccountMenu sync={{ ...base, signIn }} />);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await user.type(screen.getByLabelText("Email"), "a@b.co");
    await user.type(screen.getByLabelText("Password"), "hunter2hunter2");
    await user.keyboard("{Enter}");
    expect(signIn).toHaveBeenCalledWith("a@b.co", "hunter2hunter2");
  });

  it("shows a sign-in error instead of closing", async () => {
    const user = userEvent.setup();
    render(<AccountMenu sync={{ ...base, signIn: async () => { throw new Error("Invalid login credentials"); } }} />);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await user.type(screen.getByLabelText("Email"), "a@b.co");
    await user.type(screen.getByLabelText("Password"), "wrongpassword");
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid login credentials");
  });

  it("shows status and sign-out when signed in", async () => {
    const user = userEvent.setup();
    const signOut = vi.fn(async () => {});
    render(<AccountMenu sync={{ ...base, email: "a@b.co", status: "synced", signOut }} />);
    await user.click(screen.getByRole("button", { name: "Synced" }));
    expect(screen.getByText("a@b.co")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(signOut).toHaveBeenCalled();
  });
});
