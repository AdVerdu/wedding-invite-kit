import { describe, expect, it } from "vitest";
import { validateBlocks } from "./blocks";

const errorCodes = (result: ReturnType<typeof validateBlocks>): string[] =>
  result.ok ? [] : result.errors.map((error) => error.code);

describe("validateBlocks", () => {
  it("accepts every block type", () => {
    const blocks = [
      { type: "text", text: "Hello" },
      { type: "paragraphs", paragraphs: ["One", "Two"] },
      {
        type: "list",
        items: [
          { label: "Hotel", value: "Near the venue" },
          { label: "Map", href: "https://example.com/map" },
        ],
      },
      { type: "links", items: [{ label: "Email", href: "mailto:hi@example.com" }] },
      {
        type: "faq",
        items: [{ question: "Dress code?", answer: "Formal." }],
      },
    ];

    expect(validateBlocks(blocks, "blocks")).toEqual({ ok: true, value: blocks });
  });

  it("rejects unknown block types", () => {
    expect(errorCodes(validateBlocks([{ type: "image" }], "blocks"))).toContain(
      "invalid_block_type",
    );
  });

  it("rejects unknown keys", () => {
    expect(
      errorCodes(validateBlocks([{ type: "text", text: "Hi", extra: true }], "blocks")),
    ).toContain("unknown_key");
  });

  it("rejects empty strings", () => {
    expect(errorCodes(validateBlocks([{ type: "text", text: " " }], "blocks"))).toContain(
      "empty_string",
    );
  });

  it("rejects empty paragraph arrays and empty paragraphs", () => {
    expect(
      errorCodes(validateBlocks([{ type: "paragraphs", paragraphs: [] }], "blocks")),
    ).toContain("empty_array");
    expect(
      errorCodes(validateBlocks([{ type: "paragraphs", paragraphs: [" "] }], "blocks")),
    ).toContain("empty_string");
  });

  it("rejects malformed list items", () => {
    expect(
      errorCodes(validateBlocks([{ type: "list", items: [{ value: "No label" }] }], "blocks")),
    ).toContain("missing");
    expect(
      errorCodes(
        validateBlocks(
          [{ type: "list", items: [{ label: "Bad", href: "javascript:alert(1)" }] }],
          "blocks",
        ),
      ),
    ).toContain("invalid_url");
  });

  it("rejects malformed links and FAQ items", () => {
    expect(
      errorCodes(validateBlocks([{ type: "links", items: [{ label: "No href" }] }], "blocks")),
    ).toContain("missing");
    expect(
      errorCodes(
        validateBlocks([{ type: "faq", items: [{ question: "Q?", answer: "" }] }], "blocks"),
      ),
    ).toContain("empty_string");
  });

  it("rejects non-array and empty block collections", () => {
    expect(errorCodes(validateBlocks({}, "blocks"))).toContain("unexpected_type");
    expect(errorCodes(validateBlocks([], "blocks"))).toContain("empty_array");
  });

  it("rejects non-object blocks", () => {
    expect(errorCodes(validateBlocks(["text"], "blocks"))).toContain("expected_mapping");
  });
});
