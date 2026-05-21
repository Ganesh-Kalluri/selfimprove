import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { fingerprintStore } from "../../content/extractor/FingerprintStore";
import { questionExtractionService } from "../../content/extractor/QuestionExtractionService";
import { selectorRegistry } from "../../content/extractor/SelectorRegistry";

describe("Scraper Regression & DOM self-healing tests", () => {
  let originalInnerText: any;
  let originalGetBoundingClientRect: any;

  beforeEach(() => {
    // Basic DOM mocking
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

    // Clear fingerprint store & registry weights
    (fingerprintStore as any).store = {};
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    
    if (originalInnerText) {
      Object.defineProperty(HTMLElement.prototype, "innerText", originalInnerText);
    }
    HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  });

  it("should successfully learn a fingerprint and retrieve element when CSS selectors change", async () => {
    // 1. Setup a valid mock layout
    document.body.innerHTML = `
      <div id="parent-section">
        <section class="testbook-question-container" style="display: block;">
          <div class="question-header">Question 1</div>
          <div class="question-body">What is 2 + 2?</div>
          <div class="question-options">
            <div class="option">A) 3</div>
            <div class="option">B) 4</div>
          </div>
        </section>
      </div>
    `;

    const originalEl = document.querySelector(".testbook-question-container") as HTMLElement;
    expect(originalEl).not.toBeNull();

    // 2. Learn fingerprint
    await fingerprintStore.learnFingerprint("last_question_container", originalEl);

    // 3. Mutate classes (obfuscate selectors) to break selector registry lookup
    originalEl.className = "random-obfuscated-class-name";
    
    // Check selector search fails (normally looking for .testbook-question-container or .question-container etc)
    const matchBySelector = document.querySelector(".testbook-question-container");
    expect(matchBySelector).toBeNull();

    // 4. Try self-healing via fingerprint matching
    const healedEl = fingerprintStore.findBestMatch("last_question_container");
    expect(healedEl).not.toBeNull();
    expect(healedEl?.className).toBe("random-obfuscated-class-name");
  });

  it("should fail fingerprint recovery if similarity is below threshold", async () => {
    // 1. Setup a valid mock layout
    document.body.innerHTML = `
      <div id="parent-section">
        <section class="testbook-question-container">
          <div class="question-body">What is 2 + 2?</div>
        </section>
      </div>
    `;

    const originalEl = document.querySelector(".testbook-question-container") as HTMLElement;
    await fingerprintStore.learnFingerprint("last_question_container", originalEl);

    // 2. Clear DOM and replace with an entirely different layout/tags
    document.body.innerHTML = `
      <main id="entirely-different-structure">
        <article class="different-container">
          <p>Different content</p>
        </article>
      </main>
    `;

    // Attempting to match SECTION fingerprint against only ARTICLE/MAIN tags should fail
    const healedEl = fingerprintStore.findBestMatch("last_question_container");
    expect(healedEl).toBeNull();
  });

  it("should execute QuestionExtractionService correctly even with broken/missing solution blocks", async () => {
    document.body.innerHTML = `
      <div class="question-container">
        <div class="question-text">Identify the correct formula for velocity.</div>
        <div class="question-meta-time">Average Time: 00:45 | Your Time: 00:30</div>
      </div>
    `;

    // Mock viewport checks to return true
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function(this: HTMLElement) {
      return {
        top: 50,
        bottom: 200,
        height: 150,
        left: 0,
        right: 500,
        width: 500
      } as DOMRect;
    });

    const result = await questionExtractionService.extract();
    expect(result.questionText).toContain("Identify the correct formula for velocity.");
    expect(result.correctAnswer).toBe("[Could not extract answer]");
    expect(result.userAnswer).toBe("Not Attempted");
  });
});
