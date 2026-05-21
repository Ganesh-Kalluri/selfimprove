/**
 * VisibilityAnalyzer.ts — DOM Node Visibility & Accessibility Evaluator
 * SnipCSS-inspired analyzer to determine the real physical rendering state,
 * CSS-hidden attributes, off-screen positions, and parent visibility chains.
 */

export interface VisibilityDetails {
  isVisible: boolean;
  isHiddenByCSS: boolean;
  isOffScreen: boolean;
  opacity: number;
  reason: string;
  score: number; // 0.0 (completely hidden) to 1.0 (fully visible)
}

export class VisibilityAnalyzer {
  /**
   * Analyzes a DOM element and returns comprehensive visibility details.
   */
  public static analyze(el: HTMLElement): VisibilityDetails {
    // Standard text or comment nodes aren't HTMLElements, but just in case
    if (!el || el.nodeType !== Node.ELEMENT_NODE) {
      return {
        isVisible: false,
        isHiddenByCSS: false,
        isOffScreen: false,
        opacity: 0,
        reason: "Not an element node",
        score: 0.0
      };
    }

    try {
      const computed = window.getComputedStyle(el);
      
      // 1. Basic CSS visibility/display checks
      if (computed.display === "none") {
        return {
          isVisible: false,
          isHiddenByCSS: true,
          isOffScreen: false,
          opacity: 0,
          reason: "display: none",
          score: 0.0
        };
      }

      if (computed.visibility === "hidden" || computed.visibility === "collapse") {
        return {
          isVisible: false,
          isHiddenByCSS: true,
          isOffScreen: false,
          opacity: parseFloat(computed.opacity || "1"),
          reason: `visibility: ${computed.visibility}`,
          score: 0.0
        };
      }

      // 2. Opacity evaluation
      const opacity = parseFloat(computed.opacity || "1");
      if (opacity <= 0.01) {
        return {
          isVisible: false,
          isHiddenByCSS: true,
          isOffScreen: false,
          opacity,
          reason: "opacity is near zero",
          score: 0.1
        };
      }

      // 3. Parent tree visibility check
      const parentCheck = this.checkParentChain(el);
      if (!parentCheck.visible) {
        return {
          isVisible: false,
          isHiddenByCSS: true,
          isOffScreen: false,
          opacity,
          reason: `Parent is hidden: ${parentCheck.reason}`,
          score: 0.0
        };
      }

      // 4. Bounding rect / offset coordinates check
      const rect = el.getBoundingClientRect();
      const hasNoDimensions = rect.width <= 0 || rect.height <= 0;
      
      // Some layout tricks hide elements using clipping or size zero
      const isClippedHidden = hasNoDimensions && (computed.overflow === "hidden" || computed.position === "absolute");

      // 5. Offscreen positioning checks
      const isOffScreen = this.checkOffScreen(rect, computed);

      if (isClippedHidden) {
        return {
          isVisible: false,
          isHiddenByCSS: true,
          isOffScreen,
          opacity,
          reason: "Zero dimensions with overflow:hidden/absolute",
          score: 0.2
        };
      }

      if (isOffScreen) {
        return {
          isVisible: false,
          isHiddenByCSS: false, // may not be strictly CSS-hidden, just positioned away
          isOffScreen: true,
          opacity,
          reason: "Positioned completely outside viewport",
          score: 0.3
        };
      }

      // If width/height are 0 but has visible text content or children, it might be dynamically visible soon
      if (hasNoDimensions) {
        const hasText = !!el.textContent?.trim();
        return {
          isVisible: hasText,
          isHiddenByCSS: false,
          isOffScreen: false,
          opacity,
          reason: hasText ? "Zero dimensions but contains text content" : "Zero dimensions",
          score: hasText ? 0.6 : 0.4
        };
      }

      // Element is visible
      return {
        isVisible: true,
        isHiddenByCSS: false,
        isOffScreen: false,
        opacity,
        reason: "Rendering normally",
        score: 1.0
      };

    } catch (e) {
      return {
        isVisible: true, // fallback to safe default
        isHiddenByCSS: false,
        isOffScreen: false,
        opacity: 1,
        reason: `Analysis error: ${e instanceof Error ? e.message : String(e)}`,
        score: 0.8
      };
    }
  }

  /**
   * Evaluates if parent elements explicitly hide this node.
   */
  private static checkParentChain(el: HTMLElement): { visible: boolean; reason: string } {
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      try {
        const computed = window.getComputedStyle(parent);
        if (computed.display === "none") {
          return { visible: false, reason: "display: none on ancestor" };
        }
        if (computed.visibility === "hidden" || computed.visibility === "collapse") {
          return { visible: false, reason: "visibility: hidden on ancestor" };
        }
        const op = parseFloat(computed.opacity || "1");
        if (op <= 0.01) {
          return { visible: false, reason: "opacity: 0 on ancestor" };
        }
      } catch (_) {}
      parent = parent.parentElement;
    }
    return { visible: true, reason: "" };
  }

  /**
   * Verifies if bounding coordinates place the element entirely outside of the browser window.
   */
  private static checkOffScreen(rect: DOMRect, computed: CSSStyleDeclaration): boolean {
    // Standard viewport dimensions
    const vWidth = window.innerWidth || document.documentElement.clientWidth;
    const vHeight = window.innerHeight || document.documentElement.clientHeight;

    // Check if bounding box is completely outside the bounds
    const isOut = (
      rect.right < -100 ||
      rect.bottom < -100 ||
      rect.left > vWidth + 100 ||
      rect.top > vHeight + 100
    );

    if (isOut) return true;

    // Check absolute offset styles often used for offscreen accessibility / screen reader text hacks
    if (computed.position === "absolute" || computed.position === "fixed") {
      const leftVal = parseInt(computed.left, 10);
      const topVal = parseInt(computed.top, 10);
      if (leftVal < -2000 || topVal < -2000) {
        return true;
      }
    }

    return false;
  }
}
