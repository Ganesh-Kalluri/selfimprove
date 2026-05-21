/**
 * SyncService.ts
 * Manages database repairs, backup snapshots, restores, conflict management,
 * and media verification hashing (CDN and base64 embedded image integrity checks).
 */

import { storage } from "../services/StorageService";
import { BackupSnapshot, Question, Settings } from "../common/types";
import { logger } from "../common/logger";
import { performanceMonitor } from "./PerformanceMonitor";

export interface MediaValidationItem {
  questionId: string;
  src: string;
  type: "embedded" | "cdn" | "invalid";
  isValid: boolean;
  hash?: string;
  error?: string;
}

export interface MediaValidationReport {
  totalImages: number;
  embeddedCount: number;
  cdnCount: number;
  brokenCount: number;
  items: MediaValidationItem[];
  duplicates: { [hash: string]: string[] };
}

export class SyncService {
  /**
   * Delegates database repair to StorageService and records performance metrics.
   */
  public async repairDatabase(): Promise<{ fixed: number }> {
    performanceMonitor.recordDbTransaction();
    logger.info("SYNC_SERVICE", "Starting database repair sequence");
    const result = await storage.repairDatabase();
    logger.info("SYNC_SERVICE", `Database repair complete. Repaired ${result.fixed} items.`);
    return result;
  }

  /**
   * Delegates backup snapshot creation.
   */
  public async createBackupSnapshot(
    triggeredBy: BackupSnapshot["triggeredBy"],
    settings: Settings,
    label?: string
  ): Promise<BackupSnapshot> {
    performanceMonitor.recordDbTransaction();
    logger.info("SYNC_SERVICE", `Creating backup snapshot triggered by ${triggeredBy}`);
    return await storage.createBackupSnapshot(triggeredBy, settings, label);
  }

  /**
   * Coordinates restoring from a snapshot, ensuring a pre-restore auto-backup is created first.
   */
  public async restoreFromSnapshot(snapshotId: string, currentSettings: Settings): Promise<BackupSnapshot> {
    performanceMonitor.recordDbTransaction();
    logger.info("SYNC_SERVICE", `Restoring database from snapshot: ${snapshotId}`);
    
    // Create pre-restore auto-backup for safety
    await storage.createBackupSnapshot("manual", currentSettings, "Pre-restore Auto-Backup");
    
    const snapshot = await storage.restoreFromSnapshot(snapshotId);
    logger.info("SYNC_SERVICE", `Successfully restored database from snapshot ${snapshotId}`);
    return snapshot;
  }

  /**
   * Resolves conflicts during imports based on strategy.
   * Strategies: 'skip' | 'overwrite' | 'keep-both'
   */
  public resolveConflicts(
    existing: Question,
    incoming: Question,
    strategy: "skip" | "overwrite" | "keep-both"
  ): Question | null {
    if (strategy === "skip") {
      return null;
    }
    if (strategy === "overwrite") {
      return {
        ...incoming,
        id: existing.id, // Preserve existing ID
        savedAt: new Date().toISOString()
      };
    }
    if (strategy === "keep-both") {
      return {
        ...incoming,
        id: incoming.id + "_copy_" + Math.random().toString(36).substring(2, 6),
        savedAt: new Date().toISOString()
      };
    }
    return null;
  }

  /**
   * Validates all media embedded in questions (img tags in note or questionText).
   * Checks CDN access, parses base64 hashes, and groups duplicates.
   */
  public async validateMedia(): Promise<MediaValidationReport> {
    performanceMonitor.recordDbTransaction();
    logger.info("SYNC_SERVICE", "Starting media validation audit");
    
    const questions = await storage.getQuestions();
    const items: MediaValidationItem[] = [];
    const hashGroups: { [hash: string]: string[] } = {};

    const processSrc = async (qId: string, src: string) => {
      if (!src || src.trim() === "") {
        items.push({ questionId: qId, src, type: "invalid", isValid: false, error: "Empty src" });
        return;
      }
      
      if (src.startsWith("data:")) {
        try {
          const base64 = src.split(",")[1];
          if (!base64) throw new Error("No base64 data");
          const binaryString = atob(base64);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const hashBuffer = await crypto.subtle.digest("SHA-256", bytes.buffer);
          const hash = Array.from(new Uint8Array(hashBuffer))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          
          items.push({ questionId: qId, src, type: "embedded", isValid: true, hash });
          if (!hashGroups[hash]) hashGroups[hash] = [];
          if (!hashGroups[hash].includes(qId)) hashGroups[hash].push(qId);
        } catch (e: any) {
          items.push({ questionId: qId, src, type: "embedded", isValid: false, error: e.message });
        }
      } else {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 3000);
          const res = await fetch(src, { method: "HEAD", signal: controller.signal }).catch(() => null);
          clearTimeout(timeoutId);
          
          let getRes = null;
          if (res && res.ok) {
            const controller2 = new AbortController();
            const timeoutId2 = setTimeout(() => controller2.abort(), 3000);
            getRes = await fetch(src, { signal: controller2.signal }).catch(() => null);
            clearTimeout(timeoutId2);
          }
          
          if (getRes && getRes.ok) {
            const buffer = await getRes.arrayBuffer();
            const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
            const hash = Array.from(new Uint8Array(hashBuffer))
              .map((b) => b.toString(16).padStart(2, "0"))
              .join("");
            
            items.push({ questionId: qId, src, type: "cdn", isValid: true, hash });
            if (!hashGroups[hash]) hashGroups[hash] = [];
            if (!hashGroups[hash].includes(qId)) hashGroups[hash].push(qId);
          } else {
            items.push({ questionId: qId, src, type: "cdn", isValid: false, error: "Unreachable" });
          }
        } catch (e: any) {
          items.push({ questionId: qId, src, type: "cdn", isValid: false, error: e.message });
        }
      }
    };

    const imgRegex = /<img[^>]+src=["']([^"']*)["']/gi;
    for (const q of questions) {
      if (q.note) {
        let match;
        imgRegex.lastIndex = 0;
        while ((match = imgRegex.exec(q.note)) !== null) {
          await processSrc(q.id, match[1]);
        }
      }
      if (q.questionText) {
        let match;
        imgRegex.lastIndex = 0;
        while ((match = imgRegex.exec(q.questionText)) !== null) {
          await processSrc(q.id, match[1]);
        }
      }
    }

    const duplicates: { [hash: string]: string[] } = {};
    for (const [hash, ids] of Object.entries(hashGroups)) {
      if (ids.length > 1) {
        duplicates[hash] = ids;
      }
    }

    const report: MediaValidationReport = {
      totalImages: items.length,
      embeddedCount: items.filter((x) => x.type === "embedded" && x.isValid).length,
      cdnCount: items.filter((x) => x.type === "cdn" && x.isValid).length,
      brokenCount: items.filter((x) => !x.isValid).length,
      items,
      duplicates,
    };

    logger.info("SYNC_SERVICE", `Media validation audit completed. Found ${report.brokenCount} broken images.`);
    return report;
  }
}

export const syncService = new SyncService();
