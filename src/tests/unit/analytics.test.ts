/**
 * analytics.test.ts — Vitest unit tests for the Analytics Engine
 */

import { describe, it, expect } from "vitest";
import { Question } from "../../common/types";
import { analytics } from "../../background/analytics";

// ─── Test fixtures ────────────────────────────────────────────────────────────
const TODAY = new Date().toISOString().slice(0, 10);

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: `q_test_${Math.random()}`,
    savedAt: `${TODAY}T10:00:00.000Z`,
    date: TODAY,
    questionText: "What is 2 + 2?",
    userAnswer: "4",
    correctAnswer: "4",
    rawUserTime: "01:00",
    rawAvgTime: "02:00",
    userTimeSecs: 60,
    avgTimeSecs: 120,
    status: "Correct",
    speedClassification: "On Time ✅",
    section: "Quantitative Aptitude",
    topic: "Arithmetic",
    errorTag: null,
    note: "",
    pageUrl: "https://testbook.com/test",
    pageTitle: "Test",
    ...overrides,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────
describe("Analytics Engine", () => {
  describe("calculateDailyAccuracy", () => {
    it("should return 0% for empty questions", () => {
      const result = analytics.calculateDailyAccuracy([], TODAY);
      expect(result.total).toBe(0);
      expect(result.accuracyPercent).toBe(0);
    });

    it("should compute 100% accuracy for all correct", () => {
      const questions = [makeQuestion({ status: "Correct" }), makeQuestion({ status: "Correct" })];
      const result = analytics.calculateDailyAccuracy(questions, TODAY);
      expect(result.correct).toBe(2);
      expect(result.accuracyPercent).toBe(100);
    });

    it("should compute 50% accuracy for half correct", () => {
      const questions = [
        makeQuestion({ status: "Correct" }),
        makeQuestion({ status: "Incorrect" }),
      ];
      const result = analytics.calculateDailyAccuracy(questions, TODAY);
      expect(result.accuracyPercent).toBe(50);
    });

    it("should exclude questions from different dates", () => {
      const questions = [
        makeQuestion({ savedAt: "2025-01-01T10:00:00Z", date: "2025-01-01", status: "Correct" }),
        makeQuestion({ savedAt: "2025-01-02T10:00:00Z", date: "2025-01-02", status: "Incorrect" }),
      ];
      const result = analytics.calculateDailyAccuracy(questions, "2025-01-01");
      expect(result.total).toBe(1);
      expect(result.correct).toBe(1);
    });

    it("should return 0% when no questions were attempted today", () => {
      const questions = [makeQuestion({ status: "Unattempted" })];
      const result = analytics.calculateDailyAccuracy(questions, TODAY);
      expect(result.attempted).toBe(0);
      expect(result.accuracyPercent).toBe(0);
    });
  });

  describe("calculateTagFrequency", () => {
    it("should count all tags correctly", () => {
      const questions = [
        makeQuestion({ errorTag: "C" }),
        makeQuestion({ errorTag: "C" }),
        makeQuestion({ errorTag: "S" }),
        makeQuestion({ errorTag: "A" }),
        makeQuestion({ errorTag: null }),
      ];
      const freq = analytics.calculateTagFrequency(questions);
      expect(freq.C).toBe(2);
      expect(freq.S).toBe(1);
      expect(freq.A).toBe(1);
      expect(freq.G).toBe(0);
      expect(freq.None).toBe(1);
    });

    it("should handle empty questions array", () => {
      const freq = analytics.calculateTagFrequency([]);
      expect(freq.C).toBe(0);
      expect(freq.None).toBe(0);
    });
  });

  describe("calculateSectionBreakdown", () => {
    it("should group by section correctly", () => {
      const questions = [
        makeQuestion({ section: "Quantitative Aptitude", status: "Correct" }),
        makeQuestion({ section: "Quantitative Aptitude", status: "Incorrect" }),
        makeQuestion({ section: "Reasoning Ability", status: "Correct" }),
      ];
      const bd = analytics.calculateSectionBreakdown(questions);
      expect(bd["Quantitative Aptitude"].total).toBe(2);
      expect(bd["Quantitative Aptitude"].correct).toBe(1);
      expect(bd["Reasoning Ability"].total).toBe(1);
    });

    it("should return empty object for no questions", () => {
      const bd = analytics.calculateSectionBreakdown([]);
      expect(Object.keys(bd)).toHaveLength(0);
    });
  });
});
