/**
 * Utility functions for note parsing and separation.
 */

export function splitNote(note: string | null | undefined): { text: string; imagesHtml: string } {
  if (!note) return { text: "", imagesHtml: "" };

  // Regex to match all img tags
  const imgRegex = /<img[^>]*>/gi;
  const matches = note.match(imgRegex);
  const imagesHtml = matches ? matches.join("\n") : "";

  // Remove img tags from the text
  let text = note.replace(imgRegex, "");

  // Remove auto-generated headers
  text = text.replace(/Question image\(s\):/gi, "");

  // Clean up whitespace and newlines
  text = text.replace(/\r/g, "");
  text = text.replace(/\n\s*\n/g, "\n").trim();

  return { text, imagesHtml };
}
