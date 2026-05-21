import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  scrapeCurrentQuestion,
  findVisibleQuestionContainer,
} from "../../content/extractor";

const fixtureHtml = `
<div id="mainBox" class="test-qpip-holder">
  <div class="mob-question-holder">
    <div class="tp-left-box">
      <div>SectionsTest</div>
      <div id="questions" class="qpip-inner active">
        <div>Question No.19</div>
        <div>Skipped</div>
        <div>You were on time but not correct</div>
        <div>You: 00:01</div>
        <div>Avg: 01:34</div>
        <div>Marks 0</div>
        <div>78% answered correctly</div>
        
        <div class="aei-comprehension ng-scope">
          <div>Comprehension:(Que No. 19 - 23)</div>
          <div>Direction: Refer to the pie chart given below.</div>
          <p>
            <img alt="" src="//storage.googleapis.com/tb-img/production/21/09/6083ecf9aa61802f269f1694_Vaibhav%20Soni_Sanyukta%20Gaikar_30.9.21_D1.PNG" />
          </p>
        </div>

        <div class="detailed-question">
          <div>What is the number of passengers travelling to Delhi?</div>
        </div>

        <div class="option-item">Option A</div>
        <div class="option-item">Option B</div>
      </div>
    </div>
  </div>
</div>
`;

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
      if (this.classList.contains("qpip-inner")) return 500;
      if (this.classList.contains("aei-comprehension")) return 300;
      if (this.tagName === "IMG") return 150;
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
    
    let width = hidden ? 0 : 640;
    let height = hidden ? 0 : 32;

    if (this.classList.contains("qpip-inner")) {
      width = 700;
      height = 500;
    } else if (this.classList.contains("aei-comprehension")) {
      width = 680;
      height = 300;
    } else if (this.tagName === "IMG") {
      width = 250;
      height = 150;
    }

    return {
      x: 10,
      y: 10,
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

describe("Image Search 19 Question Test", () => {
  beforeEach(() => {
    document.body.innerHTML = fixtureHtml;
    installDomLayoutMocks();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    restoreDomLayoutMocks();
  });

  it("should extract the target image", async () => {
    const result = await scrapeCurrentQuestion();
    expect(result.note).toContain("Question image(s):");
    expect(result.note).toContain("https://storage.googleapis.com/tb-img/production/21/09/6083ecf9aa61802f269f1694_Vaibhav%20Soni_Sanyukta%20Gaikar_30.9.21_D1.PNG");
  }, 25000);
});
