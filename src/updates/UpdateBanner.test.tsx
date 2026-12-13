import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { UpdateBanner } from "./UpdateBanner";

describe("UpdateBanner", () => {
  it("shows nothing when up to date or the check fails", async () => {
    const { container, rerender } = render(<UpdateBanner check={async () => null} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
    rerender(<UpdateBanner check={async () => { throw new Error("offline"); }} />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it("installs when asked", async () => {
    const install = vi.fn().mockResolvedValue(undefined);
    render(<UpdateBanner check={async () => ({ version: "0.2.0", notes: null, install })} />);
    expect(await screen.findByText("Packaroo 0.2.0 is ready.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Update and restart" }));
    expect(install).toHaveBeenCalledOnce();
  });

  it("reports a failed install and allows retry or dismissal", async () => {
    const install = vi.fn().mockRejectedValue(new Error("Download failed"));
    render(<UpdateBanner check={async () => ({ version: "0.2.0", notes: null, install })} />);
    await userEvent.click(await screen.findByRole("button", { name: "Update and restart" }));
    expect(await screen.findByText("Download failed")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
