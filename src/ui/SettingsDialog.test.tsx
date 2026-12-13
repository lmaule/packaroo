import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { SettingsDialog } from "./SettingsDialog";

const store = vi.hoisted(() => ({ key: null as string | null }));
vi.mock("../ai/keystore", async (orig) => ({
  ...(await orig<typeof import("../ai/keystore")>()),
  keyStoreAvailable: () => true,
  getApiKey: async () => store.key,
  saveApiKey: async (k: string) => { store.key = k.trim(); },
  clearApiKey: async () => { store.key = null; },
}));
const test = vi.hoisted(() => ({ fail: false }));
vi.mock("../ai/claude", () => ({ testKey: async () => { if (test.fail) throw new Error("Claude rejected this key."); } }));

const KEY = "sk-ant-api03-abcdefghijklmnopqrstuv1234";

describe("SettingsDialog", () => {
  beforeEach(() => { store.key = null; test.fail = false; });

  it("tests, saves and masks a valid key", async () => {
    const user = userEvent.setup();
    const onKeyChange = vi.fn();
    render(<SettingsDialog signedIn onClose={() => {}} onKeyChange={onKeyChange} />);
    await user.type(screen.getByLabelText("Claude API key"), KEY);
    await user.click(screen.getByRole("button", { name: "Test and save" }));
    expect(await screen.findByText("Key works and is saved.")).toBeInTheDocument();
    expect(store.key).toBe(KEY);
    expect(screen.getByText("sk-ant-…1234")).toBeInTheDocument();
    expect(screen.queryByText(KEY)).toBeNull();
    expect(onKeyChange).toHaveBeenCalledWith(true);
  });

  it("does not save a key Claude rejects", async () => {
    test.fail = true;
    const user = userEvent.setup();
    render(<SettingsDialog signedIn onClose={() => {}} onKeyChange={() => {}} />);
    await user.type(screen.getByLabelText("Claude API key"), KEY);
    await user.click(screen.getByRole("button", { name: "Test and save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("rejected");
    expect(store.key).toBeNull();
  });

  it("refuses text that is not a key", async () => {
    const user = userEvent.setup();
    render(<SettingsDialog signedIn onClose={() => {}} onKeyChange={() => {}} />);
    await user.type(screen.getByLabelText("Claude API key"), "hello");
    await user.click(screen.getByRole("button", { name: "Test and save" }));
    expect(screen.getByRole("alert")).toHaveTextContent("sk-ant-");
  });

  it("removes a saved key and says AI needs an account when signed out", async () => {
    store.key = KEY;
    const user = userEvent.setup();
    render(<SettingsDialog signedIn={false} onClose={() => {}} onKeyChange={() => {}} />);
    expect(screen.getByText(/need an account/)).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByText("Key removed from this computer.")).toBeInTheDocument();
    expect(store.key).toBeNull();
  });
});
