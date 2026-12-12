import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { App } from "./App";
import { createTestDb } from "./test-db";

vi.mock("./ui/MapView", () => ({ MapView: () => <div data-testid="map" />, STOP_COLORS: ["#C2410C"] }));

describe("App", () => {
  it("creates a trip and opens its itinerary", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    expect(await screen.findByText(/No trips yet/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Trip name"), "Lisbon long weekend");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    expect(await screen.findByRole("heading", { name: "Lisbon long weekend" })).toBeInTheDocument();
    expect(screen.getByText(/add your first stop/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "All trips" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Lisbon long weekend/ })).toBeInTheDocument());
  });

  it("shows an error when the trip name is empty", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.click(await screen.findByRole("button", { name: "Start a trip" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/title is required/i);
  });

  it("explains how to run when not inside the desktop app", async () => {
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/tauri dev/);
  });
});
