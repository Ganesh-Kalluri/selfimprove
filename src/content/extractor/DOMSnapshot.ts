/**
 * DOMSnapshot.ts — Structural Snapshots & Style Fingerprint Recovery Engine
 * SnipCSS-inspired self-healing module that compiles DOM hierarchies into structured snapshots
 * with visual style signatures (fingerprints). Features deep search algorithms to recover lost elements.
 */

export interface DOMSnapshotNode {
  tagName: string;
  className: string;
  text: string;
  fingerprint: string;
  rect: {
    width: number;
    height: number;
    aspectRatio: number;
  };
  children: DOMSnapshotNode[];
}

export class DOMSnapshot {
  // Styles that remain highly stable even under class name changes / obfuscation
  private static readonly FINGERPRINT_PROPERTIES = [
    "display",
    "position",
    "background-color",
    "color",
    "font-size",
    "font-weight",
    "border-top-style",
    "border-top-width",
    "border-top-color",
    "padding-top",
    "padding-left",
    "margin-top",
    "margin-left",
    "box-sizing",
    "flex-direction",
    "justify-content"
  ];

  /**
   * Captures a structural snapshot of the given element and its children.
   */
  public static capture(el: HTMLElement): DOMSnapshotNode {
    const rect = el.getBoundingClientRect();
    const children: DOMSnapshotNode[] = [];

    for (let i = 0; i < el.children.length; i++) {
      const child = el.children[i];
      if (child instanceof HTMLElement) {
        children.push(this.capture(child));
      }
    }

    return {
      tagName: el.tagName.toLowerCase(),
      className: el.className,
      text: (el.innerText || el.textContent || "").trim().slice(0, 100), // Limit text capture length for matches
      fingerprint: this.computeStyleFingerprint(el),
      rect: {
        width: rect.width,
        height: rect.height,
        aspectRatio: rect.height > 0 ? rect.width / rect.height : 0
      },
      children
    };
  }

  /**
   * Computes a highly reliable style fingerprint using FNV-1a hashing on visual properties.
   */
  public static computeStyleFingerprint(el: HTMLElement): string {
    try {
      const computed = window.getComputedStyle(el);
      const signatureValues: string[] = [];

      for (const prop of this.FINGERPRINT_PROPERTIES) {
        const val = computed.getPropertyValue(prop);
        signatureValues.push(`${prop}:${val}`);
      }

      const rawString = signatureValues.join("|");
      return this.fnv1aHash(rawString);
    } catch (_) {
      return "00000000";
    }
  }

  /**
   * Recovers a lost DOM element by matching a target snapshot against the current DOM.
   * Employs advanced scoring heuristics.
   */
  public static findBestMatch(
    target: DOMSnapshotNode,
    currentRoot: HTMLElement
  ): { element: HTMLElement | null; confidence: number } {
    let bestElement: HTMLElement | null = null;
    let highestConfidence = 0.0;

    const traverse = (el: HTMLElement) => {
      const confidence = this.evaluateMatchConfidence(target, el);
      if (confidence > highestConfidence) {
        highestConfidence = confidence;
        bestElement = el;
      }

      for (let i = 0; i < el.children.length; i++) {
        const child = el.children[i];
        if (child instanceof HTMLElement) {
          traverse(child);
        }
      }
    };

    traverse(currentRoot);
    return { element: bestElement, confidence: highestConfidence };
  }

  /**
   * Computes matching confidence (0.0 to 1.0) between a target snapshot and a live element.
   */
  public static evaluateMatchConfidence(target: DOMSnapshotNode, el: HTMLElement): number {
    const elTagName = el.tagName.toLowerCase();
    if (target.tagName !== elTagName) {
      return 0.0; // Tags must match to consider it the same element structure
    }

    let score = 0.0;

    // 1. Style Fingerprint Match (High Weight: 0.45)
    const elFingerprint = this.computeStyleFingerprint(el);
    if (target.fingerprint === elFingerprint) {
      score += 0.45;
    } else {
      // Partial credit for individual CSS similarities
      let matchedProps = 0;
      try {
        const computed = window.getComputedStyle(el);
        for (const prop of this.FINGERPRINT_PROPERTIES) {
          const val = computed.getPropertyValue(prop);
          if (target.fingerprint.includes(`${prop}:${val}`)) {
            matchedProps++;
          }
        }
      } catch (_) {}
      const styleSimilarity = matchedProps / this.FINGERPRINT_PROPERTIES.length;
      score += styleSimilarity * 0.3;
    }

    // 2. Aspect Ratio & Dimensions Similarity Match (Weight: 0.25)
    const rect = el.getBoundingClientRect();
    const elAspectRatio = rect.height > 0 ? rect.width / rect.height : 0;
    const aspectDiff = Math.abs(target.rect.aspectRatio - elAspectRatio);
    const aspectMatchScore = Math.max(0, 1 - aspectDiff);
    score += aspectMatchScore * 0.15;

    const sizeTarget = target.rect.width * target.rect.height;
    const sizeEl = rect.width * rect.height;
    if (sizeTarget > 0 && sizeEl > 0) {
      const sizeRatio = Math.min(sizeTarget, sizeEl) / Math.max(sizeTarget, sizeEl);
      score += sizeRatio * 0.1;
    }

    // 3. Text Content Matching (Weight: 0.20)
    const elText = (el.innerText || el.textContent || "").trim().slice(0, 100);
    if (target.text && elText) {
      if (target.text === elText) {
        score += 0.2;
      } else if (target.text.includes(elText) || elText.includes(target.text)) {
        score += 0.1;
      }
    } else if (!target.text && !elText) {
      score += 0.2; // Match on empty containers
    }

    // 4. Classname Jaccard Similarity (Weight: 0.10)
    const targetClasses = new Set(target.className.split(/\s+/).filter(Boolean));
    const elClasses = new Set(el.className.split(/\s+/).filter(Boolean));
    if (targetClasses.size > 0 && elClasses.size > 0) {
      const intersection = [...targetClasses].filter((c) => elClasses.has(c)).length;
      const union = new Set([...targetClasses, ...elClasses]).size;
      score += (intersection / union) * 0.1;
    } else if (targetClasses.size === 0 && elClasses.size === 0) {
      score += 0.1;
    }

    return parseFloat(score.toFixed(4));
  }

  /**
   * Fast, collision-resistant FNV-1a hash function.
   */
  private static fnv1aHash(str: string): string {
    let hash = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }
}
