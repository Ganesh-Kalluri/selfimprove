import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  classifySpeed,
  getQuestionCandidateDiagnostics,
  scrapeCurrentQuestion,
} from "../../content/extractor";

const fixtureHtml = readFileSync(resolve("src/tests/fixtures/testbook-screenshot-q4.html"), "utf8");
const multilineReasoningFixtureHtml = readFileSync(
  resolve("src/tests/fixtures/testbook-reasoning-multiline.html"),
  "utf8"
);
const comprehensionImageFixtureHtml = readFileSync(
  resolve("src/tests/fixtures/testbook-comprehension-image.html"),
  "utf8"
);

const originalInnerText = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "innerText");
const originalOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

function installDomLayoutMocks(): void {
  Object.defineProperty(HTMLElement.prototype, "innerText", {
    configurable: true,
    get() {
      return this.textContent || "";
    },
    set(value: string) {
      this.textContent = value;
    },
  });

  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get() {
      if (this.classList.contains("test-question")) return 520;
      if (this.children.length > 0) return 80;
      return 24;
    },
  });

  Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });

  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function getRect(
    this: HTMLElement
  ) {
    const hidden = this.hasAttribute("hidden") || this.getAttribute("aria-hidden") === "true";
    const isChart = this.classList.contains("question-chart");
    const height = hidden ? 0 : isChart ? 310 : this.classList.contains("test-question") ? 520 : 32;
    const width = hidden ? 0 : isChart ? 520 : 640;

    return {
      x: 0,
      y: 0,
      top: 10,
      left: 10,
      right: 10 + width,
      bottom: 10 + height,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect;
  });
}

function restoreDomLayoutMocks(): void {
  if (originalInnerText) {
    Object.defineProperty(HTMLElement.prototype, "innerText", originalInnerText);
  } else {
    delete (HTMLElement.prototype as Partial<HTMLElement>).innerText;
  }

  if (originalOffsetHeight) {
    Object.defineProperty(HTMLElement.prototype, "offsetHeight", originalOffsetHeight);
  }

  HTMLElement.prototype.getBoundingClientRect = originalGetBoundingClientRect;
}

describe("Testbook extractor regressions", () => {
  beforeEach(() => {
    document.body.innerHTML = fixtureHtml;
    installDomLayoutMocks();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    restoreDomLayoutMocks();
  });

  it("selects the math-only question instead of the answered-correctly badge", async () => {
    const scraped = await scrapeCurrentQuestion();

    expect(scraped.questionText).toContain("\\frac{2}{7}");
    expect(scraped.questionText).toContain("=");
    expect(scraped.questionText).not.toMatch(/answered correctly/i);
    expect(scraped.questionText).not.toMatch(/View Solution|Re-attempt|Summary|Analytics/i);
  });

  it("normalizes skipped metadata and leaves unrevealed answers unknown", async () => {
    const scraped = await scrapeCurrentQuestion();

    expect(scraped.status).toBe("Unattempted");
    expect(scraped.rawUserTime).toBe("00:00");
    expect(scraped.rawAvgTime).toBe("00:23");
    expect(scraped.userTimeSecs).toBe(0);
    expect(scraped.avgTimeSecs).toBe(23);
    expect(scraped.speedClassification).toBe("Unclassified");
    expect(scraped.userAnswer).toBe("Not Attempted");
    expect(scraped.correctAnswer).toBe("[Could not extract answer]");
  });

  it("marks percentage accuracy text as a rejected question candidate", () => {
    const diagnostics = getQuestionCandidateDiagnostics(100);
    const badgeTrace = diagnostics.find((item) => item.text.includes("50% answered correctly"));
    const acceptedMath = diagnostics.find((item) => item.accepted && item.text.includes("2"));

    expect(badgeTrace).toBeDefined();
    expect(badgeTrace?.accepted).toBe(false);
    expect(acceptedMath?.accepted).toBe(true);
  });

  it("keeps unattempted pacing unclassified even with valid times", () => {
    expect(classifySpeed(false, 0, 23, "Unattempted")).toBe("Unclassified");
  });

  it("captures every stem line before options for multi-line reasoning questions", async () => {
    document.body.innerHTML = multilineReasoningFixtureHtml;

    const scraped = await scrapeCurrentQuestion();

    expect(scraped.questionText).toContain(
      "In the following questions select the related alphabets"
    );
    expect(scraped.questionText).toContain("FLRX : EJOT :: CKTY");
    expect(scraped.questionText).not.toMatch(/45% answered correctly/i);
    expect(scraped.questionText).not.toMatch(/BIQV|DIPQ|DHQU|BIQU|View Solution|Re-attempt/i);
    expect(scraped.status).toBe("Correct");
    expect(scraped.speedClassification).toContain("Slow");
  });

  it("adds large visible comprehension images to notes", async () => {
    document.body.innerHTML = comprehensionImageFixtureHtml;

    const scraped = await scrapeCurrentQuestion();

    expect(scraped.questionText).toContain("Comprehension");
    expect(scraped.questionText).toContain("If in hospital $M$");
    expect(scraped.note).toContain("Question image(s):");
    expect(scraped.note).toContain("<img");
    expect(scraped.note).toContain(
      "https://storage.googleapis.com/tb-img/production/23/04/Banking_Akash__Pranav_27.04.2023_G5.PNG"
    );
    expect(scraped.note).not.toContain("Download Testbook App Result Blocker");
  });

  it("extracts split-screen passage images located to the left of the question container", async () => {
    document.body.innerHTML = comprehensionImageFixtureHtml;

    // Specifically mock left column vs right column positioning
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function getRect(
      this: HTMLElement
    ) {
      const isChart = this.classList.contains("question-chart");
      const isSection = this.classList.contains("test-question");

      // Place the chart in the left pane (left: 10, right: 510)
      if (isChart) {
        return {
          left: 10,
          right: 510,
          top: 100,
          bottom: 410,
          width: 500,
          height: 300,
        } as DOMRect;
      }

      // Place the question container (section) on the right (left: 600, right: 1200)
      if (isSection) {
        return {
          left: 600,
          right: 1200,
          top: 50,
          bottom: 570,
          width: 600,
          height: 520,
        } as DOMRect;
      }

      // Default fallback for other elements
      return {
        left: 610,
        right: 1190,
        top: 60,
        bottom: 92,
        width: 580,
        height: 32,
      } as DOMRect;
    });

    const scraped = await scrapeCurrentQuestion();
    expect(scraped.note).toContain(
      "https://storage.googleapis.com/tb-img/production/23/04/Banking_Akash__Pranav_27.04.2023_G5.PNG"
    );
  });

  it("bypasses SmartCache and extracts new content when DOM text changes", async () => {
    const scraped1 = await scrapeCurrentQuestion();
    expect(scraped1.questionText).toContain("\\frac{2}{7}");

    // Change a header or question text element in the DOM
    const targetElement = document.querySelector(".test-question, [class*='question']") as HTMLElement;
    if (targetElement) {
      targetElement.textContent = "New Question content with unique wording.";
    }

    const scraped2 = await scrapeCurrentQuestion();
    expect(scraped2.questionText).toContain("New Question content");
    expect(scraped2.questionText).not.toContain("\\frac{2}{7}");
  });
});
