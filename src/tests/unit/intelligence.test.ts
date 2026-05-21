/**
 * intelligence.test.ts — Vitest unit tests for the IntelligenceAgent
 */

import { describe, it, expect } from "vitest";
import { IntelligenceAgent } from "../../background/intelligence";
import { Question } from "../../common/types";

const agent = new IntelligenceAgent();

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: `q_${Math.random()}`,
    savedAt: new Date().toISOString(),
    date: new Date().toISOString().slice(0, 10),
    questionText: "What is the profit percentage?",
    userAnswer: "20%",
    correctAnswer: "20%",
    rawUserTime: "01:30",
    rawAvgTime: "02:00",
    userTimeSecs: 90,
    avgTimeSecs: 120,
    status: "Correct",
    speedClassification: "On Time ✅",
    section: "Quantitative Aptitude",
    topic: "General",
    errorTag: null,
    note: "",
    pageUrl: "https://testbook.com/test",
    pageTitle: "Test",
    ...overrides,
  };
}

describe("IntelligenceAgent", () => {
  describe("estimateDifficulty", () => {
    it("returns Easy when user is much faster than average", () => {
      expect(agent.estimateDifficulty(30, 120)).toBe("Easy");
    });

    it("returns Medium when user is within normal range", () => {
      expect(agent.estimateDifficulty(100, 100)).toBe("Medium");
    });

    it("returns Hard when user takes significantly longer", () => {
      expect(agent.estimateDifficulty(250, 100)).toBe("Hard");
    });

    it("returns Medium when time data is null", () => {
      expect(agent.estimateDifficulty(null, null)).toBe("Medium");
    });

    it("returns Medium when avgSecs is zero to avoid division errors", () => {
      expect(agent.estimateDifficulty(100, 0)).toBe("Medium");
    });
  });

  describe("classifyTopic", () => {
    it("identifies Profit & Loss correctly", () => {
      const topic = agent.classifyTopic(
        "A shopkeeper sells an item at a profit of 20%",
        "Quantitative Aptitude"
      );
      expect(topic).toBe("Profit & Loss");
    });

    it("identifies Simple Interest correctly", () => {
      const topic = agent.classifyTopic(
        "Find the simple interest on a principal amount",
        "Quantitative Aptitude"
      );
      expect(topic).toBe("Interest (SI/CI)");
    });

    it("identifies Speed, Time & Distance correctly", () => {
      const topic = agent.classifyTopic(
        "A train travels at 60 km/h. Find the distance covered in 2 hours.",
        "Quantitative Aptitude"
      );
      expect(topic).toBe("Speed, Time & Distance");
    });

    it("identifies Syllogisms from reasoning section", () => {
      const topic = agent.classifyTopic(
        "All A are B. Some B are C. What conclusion follows?",
        "Reasoning Ability"
      );
      expect(topic).toBe("Syllogisms");
    });

    it("returns General for unidentifiable topic", () => {
      const topic = agent.classifyTopic("XYZXYZ QQQQ RRRR", "Quantitative Aptitude");
      expect(topic).toBe("General");
    });
  });

  describe("isSemanticDuplicate", () => {
    it("detects exact duplicate", () => {
      const existingQ = makeQuestion({
        questionText: "What is the value of the sum of all natural numbers from one to hundred",
      });
      expect(
        agent.isSemanticDuplicate(
          "What is the value of the sum of all natural numbers from one to hundred",
          [existingQ]
        )
      ).toBe(true);
    });

    it("detects near-duplicate with whitespace differences", () => {
      const existingQ = makeQuestion({
        questionText: "What is  the value  of the sum of natural numbers from one to hundred ?",
      });
      expect(
        agent.isSemanticDuplicate(
          "What is the value of the sum of natural numbers from one to hundred?",
          [existingQ]
        )
      ).toBe(true);
    });

    it("returns false for completely different questions", () => {
      const existingQ = makeQuestion({ questionText: "Find the area of a circle with radius 5cm" });
      expect(
        agent.isSemanticDuplicate("What is the probability of rolling a 6?", [existingQ])
      ).toBe(false);
    });

    it("returns false for empty questions array", () => {
      expect(agent.isSemanticDuplicate("Any question", [])).toBe(false);
    });

    it("returns false for very short text", () => {
      const existingQ = makeQuestion({ questionText: "Short" });
      expect(agent.isSemanticDuplicate("Short", [existingQ])).toBe(false);
    });
  });

  describe("generateMetaCognitiveAdvice", () => {
    it("gives welcome message for no data", () => {
      const result = agent.generateMetaCognitiveAdvice([]);
      expect(result.advice).toContain("Welcome");
    });

    it("gives high-performance message for >85% accuracy", () => {
      const questions = Array(20)
        .fill(null)
        .map(() => makeQuestion({ status: "Correct", errorTag: null }));
      const result = agent.generateMetaCognitiveAdvice(questions);
      expect(result.performanceScore).toBeGreaterThanOrEqual(80);
    });

    it("warns about silly slips when majority are S-tagged", () => {
      const incorrectWithS = Array(8)
        .fill(null)
        .map(() => makeQuestion({ status: "Incorrect", errorTag: "S" }));
      const correct = Array(2)
        .fill(null)
        .map(() => makeQuestion({ status: "Correct" }));
      const result = agent.generateMetaCognitiveAdvice([...incorrectWithS, ...correct]);
      expect(result.advice).toMatch(/Silly Slips|Caution/i);
    });
  });
});
