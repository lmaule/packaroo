import { validateEmail } from "./sharing";

describe("validateEmail", () => {
  it("trims and lowercases", () => expect(validateEmail("  Mum@Example.COM ")).toBe("mum@example.com"));
  it("rejects things that are not emails", () => {
    for (const bad of ["", "mum", "a@b", "a b@c.de"]) expect(() => validateEmail(bad)).toThrow();
  });
});
