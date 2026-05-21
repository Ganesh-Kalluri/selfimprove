import { describe, expect, it } from "vitest";
import {
  normalizeForDupCheck,
  calculateJaccardSimilarity,
  checkFuzzyMatch,
  getQuestionImages,
  hasIdenticalImages,
  markDynamicDuplicates,
} from "../../common/duplicates";
import { Question } from "../../common/types";

describe("Duplicate Detection Utilities", () => {
  describe("normalizeForDupCheck", () => {
    it("should strip HTML tags and keep only lowercase alphanumeric characters", () => {
      const raw = "<div>Find the value of <b>x² + 2x + 1</b>?</div>";
      expect(normalizeForDupCheck(raw)).toBe("findthevalueofx2x1");
    });

    it("should handle empty or null values gracefully", () => {
      expect(normalizeForDupCheck("")).toBe("");
      expect(normalizeForDupCheck(null)).toBe("");
      expect(normalizeForDupCheck(undefined)).toBe("");
    });
  });

  describe("calculateJaccardSimilarity", () => {
    it("should return 1.0 for identical strings", () => {
      expect(calculateJaccardSimilarity("abcde", "abcde")).toBe(1.0);
    });

    it("should return 0.0 for completely different strings", () => {
      expect(calculateJaccardSimilarity("abc", "xyz")).toBe(0.0);
    });

    it("should calculate similarity of overlapping strings correctly", () => {
      // 3-grams of "abcdef": "abc", "bcd", "cde", "def" (4 grams)
      // 3-grams of "abczef": "abc", "bcz", "cze", "zef" (4 grams)
      // Intersection: "abc" (1 gram)
      // Union: 4 + 4 - 1 = 7 grams
      // Jaccard: 1 / 7 ~ 0.14
      const sim = calculateJaccardSimilarity("abcdef", "abczef");
      expect(sim).toBeCloseTo(0.14, 2);
    });
  });

  describe("checkFuzzyMatch", () => {
    it("should return true for exact matches or substring inclusions", () => {
      expect(checkFuzzyMatch("findthevalueofx", "findthevalueofx")).toBe(true);
      expect(checkFuzzyMatch("valueofx", "findthevalueofx")).toBe(true);
      expect(checkFuzzyMatch("findthevalueofx", "valueofx")).toBe(true);
    });

    it("should match LaTeX rendering vs raw text variations via Jaccard 3-Gram", () => {
      // Scenario: LaTeX parser output vs raw scraping representation
      // New: "\frac{2}{7} of a number is 28" -> "frac27ofanumberis28"
      // Existing: "2/7 of a number is 28" -> "27ofanumberis28"
      const cleanNew = normalizeForDupCheck("frac27ofanumberis28");
      const cleanExisting = normalizeForDupCheck("27ofanumberis28");
      // Similarity:
      // "frac27ofanumberis28" -> ["fra", "rac", "ac2", "c27", "27o", "7of", "ofa", "fan", "anu", "num", "umb", "mbe", "ber", "eri", "ris", "is2", "s28"] (17 grams)
      // "27ofanumberis28" -> ["27o", "7of", "ofa", "fan", "anu", "num", "umb", "mbe", "ber", "eri", "ris", "is2", "s28"] (13 grams)
      // Intersection: 13 grams
      // Union: 17 + 13 - 13 = 17 grams
      // Jaccard: 13/17 ~ 0.76 (>= 0.72)
      expect(checkFuzzyMatch(cleanNew, cleanExisting)).toBe(true);
    });

    it("should match when trailing stems are highly similar but passages differ", () => {
      // Scenario: Different leading passages but identical trailing question stem
      const stemPart = "whatistheprobabilityofgettingatleastoneheadwhenbiasedcoinistossedthreetimes";
      const cleanNew = "passagecontaininglongtextaboutprobabilityrulesandconditionalsetstheory" + stemPart;
      const cleanExisting = "differentpassageaboutstatisticsandcointossmathematicsbackground" + stemPart;

      expect(checkFuzzyMatch(cleanNew, cleanExisting)).toBe(true);
    });

    it("should return false for completely different questions", () => {
      const q1 = normalizeForDupCheck("Find the area of a circle with radius 5 cm.");
      const q2 = normalizeForDupCheck("What is the speed of sound in air at room temperature?");
      expect(checkFuzzyMatch(q1, q2)).toBe(false);
    });
  });

  describe("getQuestionImages", () => {
    it("should extract unique image sources from questionText and notes", () => {
      const q = {
        questionText: '<p>Solve: <img src="https://example.com/fig1.png" /> and <img src="https://example.com/fig2.png" /></p>',
        note: 'Question image(s):\n<img src="https://example.com/fig2.png" />\n<img src="https://example.com/fig3.png" />',
      };
      const images = getQuestionImages(q);
      expect(images).toContain("https://example.com/fig1.png");
      expect(images).toContain("https://example.com/fig2.png");
      expect(images).toContain("https://example.com/fig3.png");
      expect(images).toHaveLength(3);
    });

    it("should return empty list when no images are present", () => {
      const q = {
        questionText: "<p>Plain text question</p>",
        note: "Some revision note without images",
      };
      expect(getQuestionImages(q)).toEqual([]);
    });
  });

  describe("hasIdenticalImages", () => {
    it("should return true for identical image source lists, regardless of order", () => {
      const list1 = ["img1.png", "img2.png"];
      const list2 = ["img2.png", "img1.png"];
      expect(hasIdenticalImages(list1, list2)).toBe(true);
    });

    it("should return false if lists are of different size", () => {
      const list1 = ["img1.png", "img2.png"];
      const list2 = ["img1.png"];
      expect(hasIdenticalImages(list1, list2)).toBe(false);
    });

    it("should return false if lists are empty", () => {
      expect(hasIdenticalImages([], [])).toBe(false);
    });
  });

  describe("markDynamicDuplicates", () => {
    const createMockQuestion = (id: string, text: string, note: string): Question => ({
      id,
      savedAt: new Date().toISOString(),
      date: "2026-05-21",
      questionText: text,
      userAnswer: "A",
      correctAnswer: "A",
      rawUserTime: null,
      rawAvgTime: null,
      userTimeSecs: null,
      avgTimeSecs: null,
      status: "Correct",
      speedClassification: "Unclassified",
      section: "Quant",
      topic: "Topic",
      errorTag: null,
      note,
      pageUrl: "",
      pageTitle: "",
    });

    it("should not mark questions as duplicate if they have the same images but completely different text (e.g. comprehension questions)", () => {
      const q1 = createMockQuestion("q1", "Find the number of women traveling to Delhi.", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");
      const q2 = createMockQuestion("q2", "Find the number of children traveling to Delhi.", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");

      const results = markDynamicDuplicates([q1, q2]);
      expect(results[0].isDuplicate).toBe(false);
      expect(results[1].isDuplicate).toBe(false);
    });

    it("should mark questions as duplicate if they have the same images and fuzzy-matching text", () => {
      const q1 = createMockQuestion("q1", "Find the value of x^2 + 2x + 1.", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");
      const q2 = createMockQuestion("q2", "Find the value of x² + 2x + 1.", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");

      const results = markDynamicDuplicates([q1, q2]);
      expect(results[0].isDuplicate).toBe(true);
      expect(results[1].isDuplicate).toBe(true);
    });

    it("should mark questions as duplicate if they have the same images and very short text", () => {
      const q1 = createMockQuestion("q1", "Q. 19", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");
      const q2 = createMockQuestion("q2", "Q. 19", "Question image(s):\n<img src=\"https://example.com/fig1.png\" />");

      const results = markDynamicDuplicates([q1, q2]);
      expect(results[0].isDuplicate).toBe(true);
      expect(results[1].isDuplicate).toBe(true);
    });
  });
});
