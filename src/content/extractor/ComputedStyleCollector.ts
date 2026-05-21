/**
 * ComputedStyleCollector.ts — Computed Style Attributes Collector
 * SnipCSS-inspired module to collect complete computed styling information of an element,
 * categorized into layout, typography, visual attributes, and CSS custom variables.
 */

export interface ComputedStyleData {
  layout: Record<string, string>;
  typography: Record<string, string>;
  visual: Record<string, string>;
  variables: Record<string, string>;
}

const CRITICAL_LAYOUT_PROPS = [
  "display",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "float",
  "clear",
  "box-sizing",
  "width",
  "height",
  "min-width",
  "min-height",
  "max-width",
  "max-height",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "flex-direction",
  "flex-wrap",
  "grid-template-columns",
  "grid-template-rows",
  "grid-column-start",
  "grid-column-end",
  "grid-row-start",
  "grid-row-end",
  "gap",
  "justify-content",
  "align-items",
  "align-self",
  "overflow",
  "overflow-x",
  "overflow-y"
];

const CRITICAL_TYPOGRAPHY_PROPS = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "text-align",
  "text-transform",
  "text-decoration-line",
  "text-decoration-color",
  "text-decoration-style",
  "letter-spacing",
  "word-spacing",
  "white-space",
  "text-overflow",
  "word-break",
  "direction"
];

const CRITICAL_VISUAL_PROPS = [
  "color",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "background-repeat",
  "background-attachment",
  "border-top-style",
  "border-top-color",
  "border-right-style",
  "border-right-color",
  "border-bottom-style",
  "border-bottom-color",
  "border-left-style",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-left-radius",
  "border-bottom-right-radius",
  "box-shadow",
  "text-shadow",
  "opacity",
  "visibility",
  "cursor",
  "pointer-events",
  "transform",
  "transition",
  "filter",
  "clip-path",
  "mask-image"
];

export class ComputedStyleCollector {
  /**
   * Captures the full computed stylesheet attributes of a DOM element.
   */
  public static collect(el: HTMLElement): ComputedStyleData {
    const layout: Record<string, string> = {};
    const typography: Record<string, string> = {};
    const visual: Record<string, string> = {};
    const variables: Record<string, string> = {};

    try {
      const computed = window.getComputedStyle(el);

      // 1. Gather layout metrics
      for (const prop of CRITICAL_LAYOUT_PROPS) {
        const val = computed.getPropertyValue(prop);
        if (val) layout[prop] = val;
      }

      // 2. Gather typography style rules
      for (const prop of CRITICAL_TYPOGRAPHY_PROPS) {
        const val = computed.getPropertyValue(prop);
        if (val) typography[prop] = val;
      }

      // 3. Gather visual decoration parameters
      for (const prop of CRITICAL_VISUAL_PROPS) {
        const val = computed.getPropertyValue(prop);
        if (val) visual[prop] = val;
      }

      // 4. Capture standard CSS custom property variables (--some-var)
      for (let i = 0; i < computed.length; i++) {
        const propName = computed[i];
        if (propName && propName.startsWith("--")) {
          const val = computed.getPropertyValue(propName);
          if (val) {
            variables[propName] = val;
          }
        }
      }
    } catch (e) {
      console.error("ComputedStyleCollector error: Failed to get computed styles", e);
    }

    return {
      layout,
      typography,
      visual,
      variables
    };
  }
}
