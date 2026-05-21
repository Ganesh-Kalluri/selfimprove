/**
 * StyleCollector.ts — CSS Style Rules & Pseudo-Element Extraction Module
 * SnipCSS-inspired engine to capture matched rules, inherited properties, and pseudo-elements.
 */

export interface PseudoStyleData {
  type: "::before" | "::after";
  content: string;
  styles: Record<string, string>;
}

export interface ElementStyleData {
  inline: Record<string, string>;
  inherited: Record<string, string>;
  pseudo: PseudoStyleData[];
}

const INHERITED_PROPERTIES = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "color",
  "line-height",
  "text-align",
  "text-transform",
  "visibility",
  "letter-spacing",
  "word-spacing",
  "white-space"
];

const CRITICAL_PSEUDO_PROPERTIES = [
  "content",
  "display",
  "position",
  "top",
  "left",
  "right",
  "bottom",
  "width",
  "height",
  "color",
  "font-family",
  "font-size",
  "background-color",
  "margin",
  "padding",
  "border"
];

export class StyleCollector {
  /**
   * Retrieves styling details for a single element including inline styles,
   * inherited properties, and pseudo-elements.
   */
  public static collect(el: HTMLElement): ElementStyleData {
    return {
      inline: this.getInlineStyles(el),
      inherited: this.getInheritedStyles(el),
      pseudo: this.getPseudoElements(el)
    };
  }

  /**
   * Reads inline styles defined directly on the element.
   */
  private static getInlineStyles(el: HTMLElement): Record<string, string> {
    const inline: Record<string, string> = {};
    if (!el.style) return inline;

    for (let i = 0; i < el.style.length; i++) {
      const prop = el.style[i];
      const val = el.style.getPropertyValue(prop);
      if (val) {
        inline[prop] = val;
      }
    }
    return inline;
  }

  /**
   * Traverses parent tree upwards to capture values of naturally inherited CSS properties.
   */
  private static getInheritedStyles(el: HTMLElement): Record<string, string> {
    const inherited: Record<string, string> = {};
    let parent = el.parentElement;

    while (parent && parent !== document.documentElement) {
      try {
        const style = window.getComputedStyle(parent);
        for (const prop of INHERITED_PROPERTIES) {
          if (!inherited[prop]) {
            const val = style.getPropertyValue(prop);
            // Default "initial" or browser empty fallbacks aren't captured unless they specify a value
            if (val && val !== "initial" && val !== "unset") {
              inherited[prop] = val;
            }
          }
        }
      } catch (_) {}
      parent = parent.parentElement;
    }
    return inherited;
  }

  /**
   * Inspects ::before and ::after pseudo-elements using getComputedStyle pseudo-arguments.
   */
  private static getPseudoElements(el: HTMLElement): PseudoStyleData[] {
    const pseudos: PseudoStyleData[] = [];
    const types: ("::before" | "::after")[] = ["::before", "::after"];

    const isJSDOM = typeof navigator !== "undefined" && 
      (navigator.userAgent?.includes("jsdom") || navigator.userAgent?.includes("Node.js"));
    const isMocked = typeof (window.getComputedStyle as any).mock !== "undefined";

    for (const type of types) {
      try {
        if (isJSDOM && !isMocked) {
          continue;
        }
        const style = window.getComputedStyle(el, type);
        const content = style.getPropertyValue("content");

        // If there's no content rule, or it's "none", or it's empty, the pseudo-element is not rendered
        if (content && content !== "none" && content !== `""` && content !== `''`) {
          const pseudoStyles: Record<string, string> = {};
          for (const prop of CRITICAL_PSEUDO_PROPERTIES) {
            const val = style.getPropertyValue(prop);
            if (val) {
              pseudoStyles[prop] = val;
            }
          }
          pseudos.push({
            type,
            content,
            styles: pseudoStyles
          });
        }
      } catch (_) {}
    }
    return pseudos;
  }
}
