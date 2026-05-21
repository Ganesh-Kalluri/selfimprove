/**
 * LayoutGraph.ts — Box-Model Coordinates & Spatial Relationship Module
 * SnipCSS-inspired layout mapper that converts DOM elements into a graph of geometric
 * nodes. Allows spatial comparison, distance calculation, and visual similarity grouping.
 */

export interface RectCoordinates {
  x: number;
  y: number;
  width: number;
  height: number;
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface BoxSpacing {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface BoxModelMetrics {
  margin: BoxSpacing;
  padding: BoxSpacing;
  border: BoxSpacing;
  contentWidth: number;
  contentHeight: number;
}

export interface LayoutGraphNode {
  id: string; // Unique path selector or temporary ID
  tagName: string;
  className: string;
  rect: RectCoordinates;
  boxModel: BoxModelMetrics;
  depth: number;
  children: LayoutGraphNode[];
}

export class LayoutGraph {
  /**
   * Generates a recursive LayoutGraph node from a root DOM element.
   */
  public static build(el: HTMLElement, depth = 0): LayoutGraphNode {
    const rect = el.getBoundingClientRect();
    const computed = window.getComputedStyle(el);

    const getPixelVal = (val: string): number => {
      const parsed = parseFloat(val);
      return isNaN(parsed) ? 0 : parsed;
    };

    const boxModel: BoxModelMetrics = {
      margin: {
        top: getPixelVal(computed.marginTop),
        right: getPixelVal(computed.marginRight),
        bottom: getPixelVal(computed.marginBottom),
        left: getPixelVal(computed.marginLeft)
      },
      padding: {
        top: getPixelVal(computed.paddingTop),
        right: getPixelVal(computed.paddingRight),
        bottom: getPixelVal(computed.paddingBottom),
        left: getPixelVal(computed.paddingLeft)
      },
      border: {
        top: getPixelVal(computed.borderTopWidth),
        right: getPixelVal(computed.borderRightWidth),
        bottom: getPixelVal(computed.borderBottomWidth),
        left: getPixelVal(computed.borderLeftWidth)
      },
      contentWidth: rect.width - getPixelVal(computed.paddingLeft) - getPixelVal(computed.paddingRight) - getPixelVal(computed.borderLeftWidth) - getPixelVal(computed.borderRightWidth),
      contentHeight: rect.height - getPixelVal(computed.paddingTop) - getPixelVal(computed.paddingBottom) - getPixelVal(computed.borderTopWidth) - getPixelVal(computed.borderBottomWidth)
    };

    const children: LayoutGraphNode[] = [];
    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i];
      if (child instanceof HTMLElement) {
        children.push(this.build(child, depth + 1));
      }
    }

    return {
      id: this.generateUniqueId(el),
      tagName: el.tagName.toLowerCase(),
      className: el.className,
      rect: {
        x: rect.x + window.scrollX,
        y: rect.y + window.scrollY,
        width: rect.width,
        height: rect.height,
        top: rect.top + window.scrollY,
        left: rect.left + window.scrollX,
        right: rect.right + window.scrollX,
        bottom: rect.bottom + window.scrollY
      },
      boxModel,
      depth,
      children
    };
  }

  /**
   * Generates a stable, unique structural path selector for identifying elements.
   */
  public static generateUniqueId(el: HTMLElement): string {
    if (el.id) {
      return `#${el.id}`;
    }

    const path: string[] = [];
    let current: HTMLElement | null = el;

    while (current && current.nodeType === Node.ELEMENT_NODE) {
      let tagName = current.tagName.toLowerCase();
      let index = 1;
      let sibling = current.previousElementSibling;

      while (sibling) {
        if (sibling.tagName === current.tagName) {
          index++;
        }
        sibling = sibling.previousElementSibling;
      }

      const indexStr = index > 1 ? `:nth-of-type(${index})` : "";
      path.unshift(`${tagName}${indexStr}`);
      current = current.parentElement;
    }

    return path.join(" > ");
  }

  /**
   * Evaluates spatial similarity between two layout nodes.
   * Compares relative aspect ratio, sizing proportions, and structural density.
   */
  public static calculateSpatialSimilarity(nodeA: LayoutGraphNode, nodeB: LayoutGraphNode): number {
    if (nodeA.tagName !== nodeB.tagName) return 0.2;

    const sizeA = nodeA.rect.width * nodeA.rect.height;
    const sizeB = nodeB.rect.width * nodeB.rect.height;
    if (sizeA === 0 && sizeB === 0) return 1.0;
    if (sizeA === 0 || sizeB === 0) return 0.4;

    const sizeRatio = Math.min(sizeA, sizeB) / Math.max(sizeA, sizeB);
    const aspectA = nodeA.rect.width / (nodeA.rect.height || 1);
    const aspectB = nodeB.rect.width / (nodeB.rect.height || 1);
    const aspectDifference = Math.abs(aspectA - aspectB);
    const aspectSimilarity = Math.max(0, 1 - aspectDifference);

    // Padding/margin style matches
    const paddingMatch = 
      Math.abs(nodeA.boxModel.padding.top - nodeB.boxModel.padding.top) < 5 &&
      Math.abs(nodeA.boxModel.padding.left - nodeB.boxModel.padding.left) < 5;

    let score = sizeRatio * 0.4 + aspectSimilarity * 0.4;
    if (paddingMatch) score += 0.2;

    return Math.min(1.0, score);
  }
}
