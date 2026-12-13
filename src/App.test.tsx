import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { App } from "./App";
import { createTestDb } from "./test-db";

vi.mock("./ui/MapView", () => ({ MapView: () => <div data-testid="map" />, }));

vi.mock("./domain/geocode", () => ({
  searchPlaces: async (q: string) => [{ providerId: null, name: q, lat: 10, lon: 20, category: null, address: null }],
}));

async function addStop(user: ReturnType<typeof userEvent.setup>, city: string) {
  await user.click(screen.getByRole("button", { name: "Add a stop" }));
  await user.type(await screen.findByLabelText("Add a stop"), city);
  await user.click(await screen.findByRole("button", { name: new RegExp(city) }, { timeout: 2000 }));
  await screen.findByRole("button", { name: `Remove ${city}` });
}
const tab = (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(screen.getByRole("button", { name }));

describe("App", () => {
  it("reorders stops and sets transport between them", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "Euro");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    for (const city of ["Paris", "Rome"]) await addStop(user, city);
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
    expect(screen.getByText(/Add a city to start building/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Packaroo" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Lisbon long weekend/ })).toBeInTheDocument());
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

describe("ideas and budget", () => {
  it("moves an idea to a day and totals a converted expense", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "Euro");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    await addStop(user, "Paris");

    await tab(user, "Ideas");
    await user.type(screen.getByLabelText("New idea"), "Louvre{Enter}");
    await user.selectOptions(await screen.findByLabelText("Add Louvre to a day"), screen.getAllByRole("option", { name: /^2\d{3}-/ })[0]);
    await waitFor(() => expect(screen.queryByLabelText("Add Louvre to a day")).not.toBeInTheDocument());
    await tab(user, "Budget");
    await user.click(screen.getByRole("button", { name: "+ Add expense" }));
    await user.type(screen.getByLabelText("Expense"), "Hotel");
    await user.type(screen.getByLabelText("Amount"), "100");
    await user.clear(screen.getByLabelText("Currency"));
    await user.type(screen.getByLabelText("Currency"), "EUR");
    await user.clear(screen.getByLabelText(/^Rate/));
    await user.type(screen.getByLabelText(/^Rate/), "1.1");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(await screen.findByTestId("total-spent")).toHaveTextContent("$110.00");
  });

  it("shows a validation error for a bad amount", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "T");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    await tab(user, "Budget");
    await user.click(await screen.findByRole("button", { name: "+ Add expense" }));
    await user.type(await screen.findByLabelText("Expense"), "Snack");
    await user.type(screen.getByLabelText("Amount"), "abc");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(await screen.findByText(/amount like 12.50/i)).toBeInTheDocument();
  });
});

describe("home currency picker and packing", () => {
  it("uses the picked home currency in the budget and tracks packing", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "UK");
    await user.selectOptions(screen.getByLabelText("Home currency"), "GBP");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    await tab(user, "Budget");
    await user.click(await screen.findByRole("button", { name: "+ Add expense" }));
    await user.type(await screen.findByLabelText("Expense"), "Tea");
    await user.type(screen.getByLabelText("Amount"), "4");
    await user.click(screen.getByRole("button", { name: "Add expense" }));
    expect(await screen.findByTestId("total-spent")).toHaveTextContent("£4.00");

    await user.click(screen.getByRole("button", { name: "+ Add expense" }));
    expect(await screen.findByRole("option", { name: "Food" })).toBeInTheDocument();
    await tab(user, "Packing");
    expect(await screen.findByText(/0 of 35 packed/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("New packing item"), "Umbrella{Enter}");
    // Enter saves the item and leaves the box focused and empty for the next one.
    expect(await screen.findByRole("checkbox", { name: "Umbrella" })).toBeInTheDocument();
    expect(screen.getByLabelText("New packing item")).toHaveFocus();
    expect(screen.getByLabelText("New packing item")).toHaveValue("");
    await user.type(screen.getByLabelText("New packing item"), "Scarf{Enter}");
    expect(await screen.findByRole("checkbox", { name: "Scarf" })).toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Umbrella" }));
    expect(await screen.findByText(/1 of 37 packed/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clothing, 1 of 11 packed" })).toBeInTheDocument();

    // Switch category, then delete it with confirmation.
    await user.click(screen.getByRole("button", { name: /^Toiletries/ }));
    expect(screen.getByRole("checkbox", { name: "Deodorant" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete category" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete category" }));
    expect(screen.queryByRole("button", { name: /^Toiletries/ })).not.toBeInTheDocument();

    // Add your own category.
    await user.click(screen.getByRole("button", { name: "New category" }));
    await user.type(screen.getByLabelText("Name"), "Beach");
    await user.click(screen.getByRole("button", { name: "Create category" }));
    expect(await screen.findByRole("button", { name: "Beach, 0 of 0 packed" })).toBeInTheDocument();
    // The deleted default is offered again.
    expect(screen.getByRole("button", { name: "Add Toiletries category" })).toBeInTheDocument();

    await tab(user, "Bookings");
    await user.type(screen.getByLabelText("Booking"), "Hotel Alba");
    await user.click(screen.getByRole("button", { name: "Add booking" }));
    expect(await screen.findByText("Hotel Alba")).toBeInTheDocument();
  });
});

describe("deleting a trip", () => {
  it("asks first, then removes the trip from the list", async () => {
    const user = userEvent.setup();
    render(<App db={await createTestDb()} />);
    await user.type(await screen.findByLabelText("Trip name"), "Old plan");
    await user.click(screen.getByRole("button", { name: "Start a trip" }));
    await user.click(await screen.findByRole("button", { name: "Packaroo" }));
    await user.click(await screen.findByRole("button", { name: "Delete Old plan" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(screen.getByText("Old plan")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete Old plan" }));
    await user.click(screen.getByRole("button", { name: "Delete trip" }));
    await waitFor(() => expect(screen.queryByText("Old plan")).toBeNull());
    expect(screen.getByText(/No trips yet/)).toBeInTheDocument();
  });
});
