/**
 * ElementSerializer.ts — High Fidelity HTML Serialization Module
 * SnipCSS-inspired serializer that flattens computed layouts, inline styles,
 * and virtualized pseudo-elements into a single, clean, self-contained HTML chunk.
 */

import { StyleCollector } from "./StyleCollector";
import { ComputedStyleCollector } from "./ComputedStyleCollector";

export class ElementSerializer {
  // Ignored tag types to maintain clean structural output
  private static readonly JUNK_TAGS = new Set([
    "script",
    "style",
    "noscript",
    "iframe",
    "template",
    "embed",
    "object"
  ]);

  // Essential attributes that must be preserved
  private static readonly WHITE_LISTED_ATTRS = new Set([
    "src",
    "href",
    "alt",
    "title",
    "colspan",
    "rowspan",
    "checked",
    "disabled",
    "placeholder",
    "value",
    "math",
    "xmlns",
    "display"
  ]);

  /**
   * Recursively serializes a DOM element into a clean, styled HTML string.
   */
  public static serialize(el: HTMLElement, inlineStyles = true): string {
    const tagName = el.tagName.toLowerCase();
    
    // Skip script, styling, and junk elements
    if (this.JUNK_TAGS.has(tagName)) {
      return "";
    }

    // Build start tag
    let html = `<${tagName}`;

    // 1. Gather whitelist attributes
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i];
      if (this.WHITE_LISTED_ATTRS.has(attr.name) || attr.name.startsWith("data-math") || attr.name.startsWith("aria-")) {
        html += ` ${attr.name}="${this.escapeHtml(attr.value)}"`;
      }
    }

    // 2. Inline critical computed styles directly
    if (inlineStyles) {
      const styleData = ComputedStyleCollector.collect(el);
      const combinedStyles: Record<string, string> = {
        ...styleData.layout,
        ...styleData.typography,
        ...styleData.visual
      };

      // Construct a clean, unified style string
      const styleString = Object.entries(combinedStyles)
        .map(([k, v]) => `${k}: ${v};`)
        .join(" ");

      if (styleString) {
        html += ` style="${this.escapeHtml(styleString)}"`;
      }
    }

    html += ">";

    // 3. Render virtual ::before pseudo-element if present
    if (inlineStyles) {
      const elStyles = StyleCollector.collect(el);
      const beforePseudo = elStyles.pseudo.find((p) => p.type === "::before");
      if (beforePseudo) {
        html += this.renderPseudoElement("before", beforePseudo);
      }
    }

    // 4. Recursively build child nodes
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child.nodeType === Node.ELEMENT_NODE) {
        html += this.serialize(child as HTMLElement, inlineStyles);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent || "";
        if (text.trim() || text === " ") {
          html += this.escapeHtml(text);
        }
      }
    }

    // 5. Render virtual ::after pseudo-element if present
    if (inlineStyles) {
      const elStyles = StyleCollector.collect(el);
      const afterPseudo = elStyles.pseudo.find((p) => p.type === "::after");
      if (afterPseudo) {
        html += this.renderPseudoElement("after", afterPseudo);
      }
    }

    html += `</${tagName}>`;
    return html;
  }

  /**
   * Translates a pseudo-element style configuration into an inline styled span.
   */
  private static renderPseudoElement(type: "before" | "after", data: any): string {
    // Strip quotes from css content rule if present e.g. "foo" -> foo
    let cleanContent = data.content;
    if (cleanContent.startsWith('"') && cleanContent.endsWith('"')) {
      cleanContent = cleanContent.slice(1, -1);
    } else if (cleanContent.startsWith("'") && cleanContent.endsWith("'")) {
      cleanContent = cleanContent.slice(1, -1);
    }

    // If content is just empty quotes or none, do not render a tag
    if (!cleanContent || cleanContent === "none" || cleanContent === "normal") {
      return "";
    }

    const styleString = Object.entries(data.styles)
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");

    return `<span data-pseudo-element="${type}" style="${this.escapeHtml(styleString)}">${this.escapeHtml(cleanContent)}</span>`;
  }

  /**
   * Standard XML character escaping.
   */
  private static escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
}
