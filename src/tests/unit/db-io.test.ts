/**
 * db-io.test.ts — Unit tests for the central Import/Export and Conflict strategy logic
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { Question } from "../../common/types";
import {
  validateAndMigrateImport,
  detectImportConflicts,
  executeImport,
  triggerPreImportBackup,
} from "../../dashboard/db-io";
import * as sendBgModule from "../../common/sendBg";

// Mock sendBg
vi.mock("../../common/sendBg", () => ({
  sendBg: vi.fn(),
}));

const TODAY = new Date().toISOString().slice(0, 10);

function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: `q_test_${Math.random().toString(36).substring(2, 9)}`,
    savedAt: `${TODAY}T10:00:00.000Z`,
    date: TODAY,
    questionText: "Dummy question text",
    userAnswer: "Option A",
    correctAnswer: "Option B",
    rawUserTime: "00:45",
    rawAvgTime: "01:15",
    userTimeSecs: 45,
    avgTimeSecs: 75,
    status: "Incorrect",
    speedClassification: "On Time ✅",
    section: "Reasoning Ability",
    topic: "Syllogisms",
    errorTag: "C",
    note: "Must review concept",
    pageUrl: "https://testbook.com/test",
    pageTitle: "Test Test",
    difficulty: "Medium",
    isDuplicate: false,
    ...overrides,
  };
}

describe("DB-IO Import & Conflict Resolver", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe("validateAndMigrateImport", () => {
    it("should throw error for invalid input payloads", () => {
      expect(() => validateAndMigrateImport(null)).toThrow("Invalid import payload");
      expect(() => validateAndMigrateImport("not-an-object")).toThrow("Invalid import payload");
    });

    it("should normalize database questions with missing properties", () => {
      const legacyPayload = {
        schemaVersion: 1,
        questions: [
          {
            questionText: "What is 5 + 5?",
            userAnswer: "10",
            status: "Correct",
            // missing id, date, section, errorTag, difficulty
          },
        ],
      };

      const result = validateAndMigrateImport(legacyPayload);
      expect(result.schemaVersion).toBe(2);
      expect(result.questions).toHaveLength(1);
      
      const q = result.questions[0];
      expect(q.id).toMatch(/^q_/);
      expect(q.date).toBe(TODAY);
      expect(q.section).toBe("Quantitative Aptitude"); // fallback section
      expect(q.difficulty).toBe("Medium"); // fallback difficulty
      expect(q.errorTag).toBeNull(); // fallback errorTag
    });

    it("should process legacy mct_questions key name", () => {
      const legacyPayload = {
        schemaVersion: 1,
        mct_questions: [
          makeQuestion({ id: "q_legacy_1" }),
        ],
      };
      const result = validateAndMigrateImport(legacyPayload);
      expect(result.questions).toHaveLength(1);
      expect(result.questions[0].id).toBe("q_legacy_1");
    });

    it("should normalize invalid status or difficulty fields", () => {
      const badPayload = {
        questions: [
          makeQuestion({
            status: "Incorrect-Bad" as any,
            difficulty: "Super-Hard" as any,
            errorTag: "Z" as any,
          }),
        ],
      };
      const result = validateAndMigrateImport(badPayload);
      const q = result.questions[0];
      expect(q.status).toBe("Unattempted"); // normalized status
      expect(q.difficulty).toBe("Medium"); // normalized difficulty
      expect(q.errorTag).toBeNull(); // normalized tag
    });
  });

  describe("detectImportConflicts", () => {
    it("should return empty conflicts list when database is empty", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true, questions: [] });
      const imported = [makeQuestion({ id: "q1" }), makeQuestion({ id: "q2" })];

      const conflicts = await detectImportConflicts(imported);
      expect(conflicts).toHaveLength(0);
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("GET_QUESTIONS", {});
    });

    it("should identify correct matching conflicts on question ID", async () => {
      const q1 = makeQuestion({ id: "q1", questionText: "Old text" });
      const q2 = makeQuestion({ id: "q2" });
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true, questions: [q1, q2] });

      const q1Import = makeQuestion({ id: "q1", questionText: "New text" });
      const q3Import = makeQuestion({ id: "q3" });

      const conflicts = await detectImportConflicts([q1Import, q3Import]);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].existing.id).toBe("q1");
      expect(conflicts[0].existing.questionText).toBe("Old text");
      expect(conflicts[0].imported.questionText).toBe("New text");
    });
  });

  describe("triggerPreImportBackup", () => {
    it("should call background action router to create a snapshot before import", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true });
      const result = await triggerPreImportBackup();
      expect(result).toBe(true);
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("CREATE_BACKUP", {
        triggeredBy: "pre-import",
        label: "Auto-Backup before Database Import",
      });
    });
  });

  describe("executeImport", () => {
    it("should save all questions when there are no conflicts", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true });
      const q1 = makeQuestion({ id: "q1" });
      const q2 = makeQuestion({ id: "q2" });

      await executeImport([q1, q2], "skip", []);
      expect(sendBgModule.sendBg).toHaveBeenCalledTimes(2);
      expect(sendBgModule.sendBg).toHaveBeenNthCalledWith(1, "SAVE_QUESTION", { ...q1, bypassDupCheck: true });
      expect(sendBgModule.sendBg).toHaveBeenNthCalledWith(2, "SAVE_QUESTION", { ...q2, bypassDupCheck: true });
    });

    it("should respect the 'skip' strategy for conflicts", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true });
      const qExisting = makeQuestion({ id: "q_conflict" });
      const qImported = makeQuestion({ id: "q_conflict", questionText: "Skipped overwrite" });
      const qNew = makeQuestion({ id: "q_new" });

      await executeImport(
        [qImported, qNew],
        "skip",
        [{ existing: qExisting, imported: qImported }]
      );

      // Only q_new should be saved. q_conflict is skipped.
      expect(sendBgModule.sendBg).toHaveBeenCalledTimes(1);
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("SAVE_QUESTION", { ...qNew, bypassDupCheck: true });
    });

    it("should respect the 'overwrite' strategy for conflicts", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true });
      const qExisting = makeQuestion({ id: "q_conflict" });
      const qImported = makeQuestion({ id: "q_conflict", questionText: "Perform overwrite" });
      const qNew = makeQuestion({ id: "q_new" });

      await executeImport(
        [qImported, qNew],
        "overwrite",
        [{ existing: qExisting, imported: qImported }]
      );

      // Both q_conflict (the imported version) and q_new should be saved.
      expect(sendBgModule.sendBg).toHaveBeenCalledTimes(2);
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("SAVE_QUESTION", { ...qImported, bypassDupCheck: true });
      expect(sendBgModule.sendBg).toHaveBeenCalledWith("SAVE_QUESTION", { ...qNew, bypassDupCheck: true });
    });

    it("should respect the 'keep-both' strategy by renaming conflict IDs", async () => {
      vi.mocked(sendBgModule.sendBg).mockResolvedValue({ success: true });
      const qExisting = makeQuestion({ id: "q_conflict" });
      const qImported = makeQuestion({ id: "q_conflict", questionText: "Imported duplicate copy" });

      await executeImport(
        [qImported],
        "keep-both",
        [{ existing: qExisting, imported: qImported }]
      );

      expect(sendBgModule.sendBg).toHaveBeenCalledTimes(1);
      
      const savedArg = vi.mocked(sendBgModule.sendBg).mock.calls[0][1] as Question;
      expect(savedArg.id).not.toBe("q_conflict"); // must be renamed
      expect(savedArg.id).toMatch(/^q_/);
      expect(savedArg.questionText).toBe("Imported duplicate copy");
    });
  });
});
