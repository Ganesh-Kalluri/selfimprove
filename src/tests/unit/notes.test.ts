import { describe, expect, it } from "vitest";
import { splitNote } from "../../common/notes";

describe("splitNote utility", () => {
  it("should handle empty or null notes", () => {
    expect(splitNote("")).toEqual({ text: "", imagesHtml: "" });
    expect(splitNote(null)).toEqual({ text: "", imagesHtml: "" });
    expect(splitNote(undefined)).toEqual({ text: "", imagesHtml: "" });
  });

  it("should split normal text note without images", () => {
    expect(splitNote("This is a simple revision note")).toEqual({
      text: "This is a simple revision note",
      imagesHtml: "",
    });
  });

  it("should split note containing only images", () => {
    const note = 'Question image(s):\n<img src="https://example.com/img1.png" alt="img1" />';
    expect(splitNote(note)).toEqual({
      text: "",
      imagesHtml: '<img src="https://example.com/img1.png" alt="img1" />',
    });
  });

  it("should split mixed note content", () => {
    const note = `Question image(s):
<img src="https://example.com/img1.png" alt="img1" />
<img src="https://example.com/img2.png" alt="img2" />
Check the geometry of triangles.`;

    const result = splitNote(note);
    expect(result.text).toBe("Check the geometry of triangles.");
    expect(result.imagesHtml).toBe(
      '<img src="https://example.com/img1.png" alt="img1" />\n<img src="https://example.com/img2.png" alt="img2" />'
    );
  });
});
