/**
 * storage.test.ts — Unit tests for MCTracker storage lifecycle operations
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { storage } from "../../background/storage";
import { Question } from "../../common/types";

describe("MCTracker Database Operations", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  function mockStorageWithQuestions(questions: Question[]) {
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
      transaction: () => ({
        objectStore: () => ({
          clear: () => {
            const req: any = {};
            setTimeout(() => {
              if (req.onsuccess) req.onsuccess();
            }, 0);
            return req;
          },
          put: () => {
            const req: any = {};
            setTimeout(() => {
              if (req.onsuccess) req.onsuccess();
            }, 0);
            return req;
          },
        }),
        oncomplete: null,
        onerror: null,
      }),
    } as any);
  }

  describe("getQuestionsPaginated", () => {
    it("should return the correct subset of questions based on page and pageSize", async () => {
      const questionsList: Question[] = Array(50)
        .fill(null)
        .map((_, i) => ({
          id: `q_${i}`,
          savedAt: new Date(Date.now() - i * 1000).toISOString(),
          date: "2026-05-21",
          questionText: `Question number ${i}`,
          status: "Correct",
          section: "Quantitative Aptitude",
          userAnswer: "",
          correctAnswer: "",
        }));

      mockStorageWithQuestions(questionsList);

      // Fetch page 0, size 20 -> items index 0 to 19
      const page0 = await storage.getQuestionsPaginated(0, 20);
      expect(page0.items).toHaveLength(20);
      expect(page0.items[0].id).toBe("q_0");
      expect(page0.total).toBe(50);
      expect(page0.totalPages).toBe(3);

      // Fetch page 2, size 20 -> items index 40 to 49
      const page2 = await storage.getQuestionsPaginated(2, 20);
      expect(page2.items).toHaveLength(10);
      expect(page2.items[0].id).toBe("q_40");
    });
  });

  describe("createBackupSnapshot", () => {
    it("should compile database snapshot matching structure", async () => {
      const qList: Question[] = [
        {
          id: "q_snap_test",
          savedAt: new Date().toISOString(),
          date: "2026-05-21",
          questionText: "Text",
          status: "Correct",
          section: "Reasoning Ability",
          userAnswer: "",
          correctAnswer: "",
        },
      ];

      mockStorageWithQuestions(qList);

      // Mock write destination store
      let snapshotSaved: any = null;
      vi.spyOn(storage as any, "getStore").mockResolvedValue({
        getAll: () => {
          const req: any = {};
          setTimeout(() => {
            req.result = qList;
            if (req.onsuccess) req.onsuccess();
          }, 0);
          return req;
        },
        put: (snap: any) => {
          snapshotSaved = snap;
          const req: any = {};
          setTimeout(() => {
            if (req.onsuccess) req.onsuccess();
          }, 0);
          return req;
        },
      } as any);

      const settings = {
        theme: "dark",
        syncInterval: 30,
        enableIntelligence: true,
      };

      const result = await storage.createBackupSnapshot("pre-clear", settings, "Pre-clear snapshot");
      expect(result).not.toBeNull();
      expect(result.triggeredBy).toBe("pre-clear");
      expect(result.label).toBe("Pre-clear snapshot");
      expect(result.questionCount).toBe(1);
      expect(result.questions[0].id).toBe("q_snap_test");
      expect(result.settings).toEqual(settings);
      
      expect(snapshotSaved).toEqual(result);
    });
  });
});
