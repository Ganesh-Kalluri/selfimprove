/**
 * StyleReconstruction.ts
 * Captures computed styles, inherited styles, pseudo-elements, CSS variables,
 * gradients, transforms, transitions, fonts, and animations.
 * Scans stylesheets for matching @font-face and @keyframes rules, generating near-lossless output.
 */

import { logger } from "../runtime";
import { ComputedStyleCollector } from "./ComputedStyleCollector";
import { StyleCollector } from "./StyleCollector";

export class StyleReconstruction {
  /**
   * Reconstructs the target element's markup and CSS into a self-contained, high-fidelity block.
   */
  public static reconstruct(el: HTMLElement): string {
    logger.info("STYLE_RECONSTRUCT", `Initiating SnipCSS reconstruction for <${el.tagName.toLowerCase()}>`);
    
    // 1. Gather relevant @font-face and @keyframes rules from page styleSheets
    const cssRulesText = this.extractKeyframesAndFonts(el);
    let styleHeader = "";
    if (cssRulesText) {
      styleHeader = `<style data-mct-ignore="true">\n${cssRulesText}</style>\n`;
    }

    // 2. Perform deep styling serialization of element tree
    const serializedHtml = this.serializeTree(el);

    return styleHeader + serializedHtml;
  }

  /**
   * Scans document stylesheets for font-face and keyframe animations referenced by the element or its descendants.
   */
  private static extractKeyframesAndFonts(el: HTMLElement): string {
    const fontFamilies = new Set<string>();
    const animationNames = new Set<string>();

    const traverse = (node: Element) => {
      try {
        const style = window.getComputedStyle(node);
        const font = style.getPropertyValue("font-family");
        if (font) {
          font.split(",").forEach((f) => {
            const cleanName = f.trim().replace(/['"]/g, "");
            if (cleanName) fontFamilies.add(cleanName);
          });
        }
        const anim = style.getPropertyValue("animation-name");
        if (anim && anim !== "none") {
          animationNames.add(anim.trim());
        }
      } catch (_) {}

      for (let i = 0; i < node.children.length; i++) {
        traverse(node.children[i]);
      }
    };

    traverse(el);

    let extractedCss = "";

    try {
      for (let i = 0; i < document.styleSheets.length; i++) {
        const sheet = document.styleSheets[i];
        try {
          const rules = sheet.cssRules || sheet.rules;
          if (!rules) continue;

          for (let j = 0; j < rules.length; j++) {
            const rule = rules[j];
            if (rule.type === CSSRule.FONT_FACE_RULE) {
              const fontFaceRule = rule as CSSFontFaceRule;
              const family = fontFaceRule.style.getPropertyValue("font-family").replace(/['"]/g, "").trim();
              if (fontFamilies.has(family)) {
                extractedCss += fontFaceRule.cssText + "\n";
              }
            } else if (rule.type === CSSRule.KEYFRAMES_RULE) {
              const keyframesRule = rule as CSSKeyframesRule;
              if (animationNames.has(keyframesRule.name)) {
                extractedCss += keyframesRule.cssText + "\n";
              }
            }
          }
        } catch (_) {
          // Ignore cross-origin access errors
        }
      }
    } catch (_) {}

    return extractedCss.trim();
  }

  /**
   * Recursively serialize node tree, applying computed layouts, variables, and virtualized pseudos.
   */
  private static serializeTree(el: HTMLElement): string {
    const tagName = el.tagName.toLowerCase();
    if (["script", "style", "noscript", "iframe", "template"].includes(tagName)) {
      return "";
    }

    let html = `<${tagName}`;

    // Whitelist attributes preservation
    const whitelist = ["src", "href", "alt", "title", "colspan", "rowspan", "checked", "disabled", "value"];
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i];
      if (whitelist.includes(attr.name) || attr.name.startsWith("data-") || attr.name.startsWith("aria-")) {
        html += ` ${attr.name}="${this.escapeHtml(attr.value)}"`;
      }
    }

    // Build exhaustive CSS styling properties
    const computedStyles = ComputedStyleCollector.collect(el);
    const combinedStyles: Record<string, string> = {
      ...computedStyles.layout,
      ...computedStyles.typography,
      ...computedStyles.visual,
      ...computedStyles.variables, // Capture CSS Variables
    };

    // Construct a clean, unified style string
    const styleString = Object.entries(combinedStyles)
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");

    if (styleString) {
      html += ` style="${this.escapeHtml(styleString)}"`;
    }

    html += ">";

    // Virtual ::before pseudo element
    const elStyles = StyleCollector.collect(el);
    const beforePseudo = elStyles.pseudo.find((p) => p.type === "::before");
    if (beforePseudo) {
      html += this.renderPseudoElement("before", beforePseudo);
    }

    // Children recursion
    for (let i = 0; i < el.childNodes.length; i++) {
      const child = el.childNodes[i];
      if (child.nodeType === Node.ELEMENT_NODE) {
        html += this.serializeTree(child as HTMLElement);
      } else if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent || "";
        if (text.trim() || text === " ") {
          html += this.escapeHtml(text);
        }
      }
    }

    // Virtual ::after pseudo element
    const afterPseudo = elStyles.pseudo.find((p) => p.type === "::after");
    if (afterPseudo) {
      html += this.renderPseudoElement("after", afterPseudo);
    }

    html += `</${tagName}>`;
    return html;
  }

  private static renderPseudoElement(type: "before" | "after", data: any): string {
    let content = data.content;
    if (content.startsWith('"') && content.endsWith('"')) {
      content = content.slice(1, -1);
    } else if (content.startsWith("'") && content.endsWith("'")) {
      content = content.slice(1, -1);
    }

    if (!content || content === "none" || content === "normal") {
      return "";
    }

    const styleString = Object.entries(data.styles)
      .map(([k, v]) => `${k}: ${v};`)
      .join(" ");

    return `<span data-pseudo-element="${type}" style="${this.escapeHtml(styleString)}">${this.escapeHtml(content)}</span>`;
  }

  private static escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
}
