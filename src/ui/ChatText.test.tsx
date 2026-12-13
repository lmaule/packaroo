import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChatText } from "./ChatText";

describe("ChatText", () => {
  it("renders bold and bullets instead of raw markdown", () => {
    const { container } = render(<ChatText text={"**Fly:** quick\n- one **bold**\n- two"} />);
    expect(screen.getByText("Fly:").tagName).toBe("STRONG");
    expect(container.querySelectorAll("li")).toHaveLength(2);
    expect(container.textContent).not.toContain("**");
  });
});
