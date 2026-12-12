import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { App } from "./App";
import { createTestDb } from "./test-db";

vi.mock("./ui/MapView", () => ({ MapView: () => <div data-testid="map" />, STOP_COLORS: ["#C2410C"] }));

vi.mock("./domain/geocode", () => ({
  searchPlaces: async (q: string) => [{ providerId: null, name: q, lat: 10, lon: 20, category: null, address: null }],
}));

describe("App", () => {
  it("reorders stops and sets transport between them", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "Euro");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    for (const city of ["Paris", "Rome"]) {
      await user.type(await screen.findByLabelText("Add a stop"), city);
      await user.click(await screen.findByRole("button", { name: new RegExp(city) }, { timeout: 2000 }));
      await screen.findByRole("button", { name: `Remove ${city}` });
    }
    await user.selectOptions(screen.getByLabelText("Transport from Paris to Rome"), "train");
    expect(screen.getByLabelText("Transport from Paris to Rome")).toHaveValue("train");
    await user.click(screen.getByRole("button", { name: "Move Rome up" }));
    await waitFor(() => expect(screen.getByLabelText(/Transport from Rome to Paris/)).toHaveValue(""));
    expect(screen.getAllByRole("button", { name: /^Remove (Paris|Rome)$/ })[0]).toHaveAccessibleName("Remove Rome");
  });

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
