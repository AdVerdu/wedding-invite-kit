import { describe, expect, it } from "vitest";
import { isTallyUrl, tallyFormId } from "./url";

describe("Tally URLs", () => {
  it("accepts embed URLs and extracts the form id", () => {
    expect(tallyFormId("https://tally.so/embed/abc123")).toBe("abc123");
    expect(tallyFormId("https://tally.so/embed/abc123?transparentBackground=1")).toBe("abc123");
    expect(tallyFormId("https://tally.so/embed/abc123/")).toBe("abc123");
    expect(isTallyUrl("https://tally.so/embed/abc123")).toBe(true);
  });

  it("rejects share URLs and non-embed paths", () => {
    expect(tallyFormId("https://tally.so/r/abc123")).toBeNull();
    expect(tallyFormId("https://tally.so/embed/")).toBeNull();
    expect(tallyFormId("https://tally.so/embed/a_b")).toBeNull();
    expect(isTallyUrl("https://tally.so/r/abc123")).toBe(false);
  });

  it("rejects non-Tally and insecure URLs", () => {
    expect(isTallyUrl("http://tally.so/embed/abc123")).toBe(false);
    expect(isTallyUrl("https://example.com/embed/abc123")).toBe(false);
    expect(isTallyUrl("not-a-url")).toBe(false);
  });
});
