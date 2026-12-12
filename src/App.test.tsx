import { render, screen } from "@testing-library/react";
import { App } from "./App";

describe("App", () => {
  it("shows the app name and the start button", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Waymark" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start a trip" })).toBeInTheDocument();
  });
});
