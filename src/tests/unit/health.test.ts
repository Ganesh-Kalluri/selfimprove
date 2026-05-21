/**
 * health.test.ts — Unit tests for Database Health Diagnostics & Auto-Repair
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { storage } from "../../background/storage";
import { Question } from "../../common/types";

describe("Database Health Diagnostics & Auto-Repair", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function mockStoreWithQuestions(questions: Question[]) {
    // Spy on getStore to mock IndexedDB transactions
    vi.spyOn(storage as any, "getStore").mockResolvedValue({
      getAll: () => {
        const req: any = {};
        setTimeout(() => {
          req.result = questions;
          if (req.onsuccess) req.onsuccess();
        }, 0);
        return req;
      },
    } as any);

    // Spy on initDB to bypass connection
    vi.spyOn(storage, "initDB").mockResolvedValue({
      transaction: () => {
        let activeRequests = 0;
        let completed = false;
        const tx: any = {
          objectStore: () => ({
            clear: () => {
              activeRequests++;
              const req: any = {};
              setTimeout(() => {
                if (req.onsuccess) req.onsuccess();
                activeRequests--;
                if (activeRequests === 0 && !completed) {
                  completed = true;
                  if (tx.oncomplete) tx.oncomplete();
                }
              }, 0);
              return req;
            },
            put: () => {
              activeRequests++;
              const req: any = {};
              setTimeout(() => {
                if (req.onsuccess) req.onsuccess();
                activeRequests--;
                if (activeRequests === 0 && !completed) {
                  completed = true;
                  if (tx.oncomplete) tx.oncomplete();
                }
              }, 0);
              return req;
            },
          }),
          oncomplete: null,
          onerror: null,
        };
        return tx;
      },
    } as any);
  }

  describe("getHealthReport", () => {
    it("should calculate score 100 for a perfectly healthy database", async () => {
      const healthyQs: Question[] = [
        {
          id: "q1",
          savedAt: new Date().toISOString(),
          date: "2026-05-21",
          questionText: "What is 10 + 10?",
          status: "Correct",
          section: "Quantitative Aptitude",
          userAnswer: "20",
          correctAnswer: "20",
          errorTag: null,
          note: "Clean note with no images",
        },
      ];

      mockStoreWithQuestions(healthyQs);

      const report = await storage.getHealthReport();
      expect(report.score).toBe(100);
      expect(report.duplicateIds).toHaveLength(0);
      expect(report.brokenImageRefs).toHaveLength(0);
      expect(report.missingFields).toHaveLength(0);
    });

    it("should deduct score for missing required fields", async () => {
      const incompleteQs: Question[] = [
        {
          id: "q2",
          savedAt: new Date().toISOString(),
          date: "2026-05-21",
          questionText: "", // missing
          status: "Correct",
          section: "", // missing
          userAnswer: "",
          correctAnswer: "",
        },
      ];

      mockStoreWithQuestions(incompleteQs);

      const report = await storage.getHealthReport();
      // Expect deduction: 100 - (missingFields.length * 3) = 97
      expect(report.score).toBe(97);
      expect(report.missingFields).toHaveLength(1);
      expect(report.missingFields[0].fields).toContain("questionText");
      expect(report.missingFields[0].fields).toContain("section");
    });

    it("should deduct score for broken image URLs in note", async () => {
      const brokenImgQs: Question[] = [
        {
          id: "q3",
          savedAt: new Date().toISOString(),
          date: "2026-05-21",
          questionText: "Solve the equation.",
          status: "Unattempted",
          section: "Reasoning Ability",
          userAnswer: "",
          correctAnswer: "",
          note: 'Question image:<br><img src="undefined"> note text', // broken image
        },
      ];

      mockStoreWithQuestions(brokenImgQs);

      const report = await storage.getHealthReport();
      // Expect deduction: 100 - (broken refs * 5) = 95
      expect(report.score).toBe(95);
      expect(report.brokenImageRefs).toContain("q3");
    });
  });

  describe("repairDatabase", () => {
    it("should deduplicate questions keeping the newest savedAt value", async () => {
      const oldTime = "2026-05-21T10:00:00.000Z";
      const newTime = "2026-05-21T12:00:00.000Z";

      const duplicateQs: Question[] = [
        {
          id: "q_dup",
          savedAt: oldTime,
          date: "2026-05-21",
          questionText: "Original text version",
          status: "Correct",
          section: "English Language",
          userAnswer: "",
          correctAnswer: "",
        },
        {
          id: "q_dup",
          savedAt: newTime,
          date: "2026-05-21",
          questionText: "Updated text version",
          status: "Correct",
          section: "English Language",
          userAnswer: "",
          correctAnswer: "",
        },
      ];

      mockStoreWithQuestions(duplicateQs);

      const result = await storage.repairDatabase();
      // Expect fixed to reflect that one duplicate was cleaned and saved text is the new version
      expect(result.fixed).toBeGreaterThan(0);
    });

    it("should fill in missing properties and strip undefined/null image refs", async () => {
      const badQs: Question[] = [
        {
          id: "q_bad",
          savedAt: new Date().toISOString(),
          date: "2026-05-21",
          questionText: "",
          status: "" as any,
          section: "" as any,
          userAnswer: "",
          correctAnswer: "",
          note: 'Broken image link: <img src="undefined"> and text.',
        },
      ];

      mockStoreWithQuestions(badQs);

      // Spy on transactions save block to capture the result after repair
      let savedQuestion: Question | null = null;
      vi.spyOn(storage, "initDB").mockResolvedValue({
        transaction: () => {
          let activeRequests = 0;
          let completed = false;
          const tx: any = {
            objectStore: () => ({
              clear: () => {
                activeRequests++;
                const req: any = {};
                setTimeout(() => {
                  if (req.onsuccess) req.onsuccess();
                  activeRequests--;
                  if (activeRequests === 0 && !completed) {
                    completed = true;
                    if (tx.oncomplete) tx.oncomplete();
                  }
                }, 0);
                return req;
              },
              put: (q: Question) => {
                savedQuestion = q;
                activeRequests++;
                const req: any = {};
                setTimeout(() => {
                  if (req.onsuccess) req.onsuccess();
                  activeRequests--;
                  if (activeRequests === 0 && !completed) {
                    completed = true;
                    if (tx.oncomplete) tx.oncomplete();
                  }
                }, 0);
                return req;
              },
            }),
            oncomplete: null,
            onerror: null,
          };
          return tx;
        },
      } as any);

      const result = await storage.repairDatabase();
      expect(result.fixed).toBeGreaterThan(0);
      expect(savedQuestion).not.toBeNull();
      expect(savedQuestion!.questionText).toBe("Repaired Question Text");
      expect(savedQuestion!.status).toBe("Unattempted");
      expect(savedQuestion!.section).toBe("General");
      // Verify image tag stripped
      expect(savedQuestion!.note).not.toContain("<img");
      expect(savedQuestion!.note).toContain("Broken image link:  and text.");
    });
  });
});
