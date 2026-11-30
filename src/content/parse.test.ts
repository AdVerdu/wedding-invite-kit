import { describe, expect, it } from "vitest";
import { parseContentYaml } from "./parse";

describe("parseContentYaml", () => {
  it("parses a YAML mapping", () => {
    expect(parseContentYaml("couple:\n  names: [Ana, Luis]\n")).toEqual({
      ok: true,
      value: { couple: { names: ["Ana", "Luis"] } },
    });
  });

  it("returns non-mapping input as unknown", () => {
    expect(parseContentYaml("hello")).toEqual({ ok: true, value: "hello" });
  });

  it("returns empty input as null", () => {
    expect(parseContentYaml("   \n")).toEqual({ ok: true, value: null });
  });

  it("reports malformed YAML without leaking source values", () => {
    const source = "private-value: [";
    const result = parseContentYaml(source);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(JSON.stringify(result.errors)).not.toContain("private-value");
    }
  });
});
