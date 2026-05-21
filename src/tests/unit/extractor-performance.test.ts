import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { questionExtractionService } from "../../content/extractor/QuestionExtractionService";

describe("Extractor Performance & Optimization Benchmarks", () => {
  let originalInnerText: any;
  let originalGetBoundingClientRect: any;

  beforeEach(() => {
    originalInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText");
    Object.defineProperty(HTMLElement.prototype, "innerText", {
      configurable: true,
      get() {
        return this.textContent || "";
      },
      set(value: string) {
        this.textContent = value;
      },
    });

    originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return {
        x: 0,
        y: 0,
        top: 10,
        left: 10,
        right: 650,
        bottom: 530,
        width: 640,
        height: 520,
        toJSON: () => ({}),
      } as DOMRect;
    });
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    
    if (originalInnerText) {
      Object.defineProperty(HTMLElement.prototype, "innerText", originalInnerText);
    }
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  });

  it("should extract questions in under 50ms even with massive DOM sizes", async () => {
    // Generate a massive DOM size (e.g. 2000 elements)
    const container = document.createElement("div");
    container.className = "question-container";
    container.innerHTML = `<div class="question-text">Performance Test Question</div>`;

    for (let i = 0; i < 2000; i++) {
      const child = document.createElement("div");
      child.className = `junk-class-${i} other-junk`;
      child.textContent = `Junk content node ${i}`;
      container.appendChild(child);
    }

    document.body.appendChild(container);

    // Warm up
    await questionExtractionService.extract();

    const startTime = performance.now();
    const result = await questionExtractionService.extract();
    const duration = performance.now() - startTime;

    console.log(`[PERFORMANCE] Massive DOM extraction took ${duration.toFixed(2)}ms`);
    expect(result.questionText).toContain("Performance Test Question");
    // Assert that the pipeline is highly optimized and executes within 50ms
    expect(duration).toBeLessThan(50);
  });
});
