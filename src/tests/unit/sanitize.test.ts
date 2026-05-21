import { describe, expect, it } from "vitest";
import { escapeHtmlAttribute, sanitizeHtml, stripHtmlToText } from "../../common/sanitize";

describe("sanitizeHtml", () => {
  it("keeps safe formatting and table markup", () => {
    const html = `<p>Hello <b>world</b></p><table class="mct-table hostile"><tr><td colspan="2">A</td></tr></table>`;
    const safe = sanitizeHtml(html);

    expect(safe).toContain("<b>world</b>");
    expect(safe).toContain('<table class="mct-table">');
    expect(safe).toContain('<td colspan="2">A</td>');
    expect(safe).not.toContain("hostile");
  });

  it("strips scripts, unsafe elements, and event handlers", () => {
    const html = `<img src=x onerror="alert(1)"><script>alert(2)</script><b onclick="x()">Safe</b><iframe src="x"></iframe>`;
    const safe = sanitizeHtml(html);

    expect(safe).toContain("<b>Safe</b>");
    expect(safe).not.toContain("<script");
    expect(safe).not.toContain("onerror");
    expect(safe).not.toContain("<iframe");
    expect(safe).not.toContain("onclick");
  });

  it("keeps safe note images and removes unsafe image sources", () => {
    const safe = sanitizeHtml(
      `<img src="https://storage.googleapis.com/tb-img/question.png" alt="Chart" onerror="x"><img src="javascript:alert(1)" alt="bad">`
    );

    expect(safe).toContain('<img src="https://storage.googleapis.com/tb-img/question.png"');
    expect(safe).toContain('alt="Chart"');
    expect(safe).toContain('loading="lazy"');
    expect(safe).not.toContain("javascript:");
    expect(safe).not.toContain("onerror");
  });

  it("returns plain searchable text after stripping markup", () => {
    expect(stripHtmlToText(`<p>Find <b>x</b><br/>now</p>`)).toBe("Find x now");
  });

  it("escapes attribute-breaking quotes", () => {
    expect(escapeHtmlAttribute(`" bad='x'`)).toBe("&quot; bad=&#39;x&#39;");
  });
});
