/**
 * media-restore.ts — Media Validation and Restoration Pipeline
 */

import { Question } from "../common/types";
import { logger } from "../common/logger";

export interface MediaAuditItem {
  questionId: string;
  src: string;
  type: "embedded" | "cdn" | "invalid";
  isValid: boolean;
  hash?: string;
  error?: string;
}

export interface MediaAuditReport {
  totalImages: number;
  embeddedCount: number;
  cdnCount: number;
  brokenCount: number;
  items: MediaAuditItem[];
  duplicates: { [hash: string]: string[] }; // SHA-256 hash -> list of question IDs
}

// Compute SHA-256 hash of an ArrayBuffer
async function computeSha256(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Convert base64 data URL to ArrayBuffer
function base64ToArrayBuffer(dataUrl: string): ArrayBuffer {
  const base64 = dataUrl.split(",")[1];
  if (!base64) throw new Error("Invalid data URL format");
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Runs an audit on all media elements (images) across all questions.
 */
export async function auditMedia(questions: Question[]): Promise<MediaAuditReport> {
  logger.info("MEDIA-RESTORE", `Starting media audit on ${questions.length} questions`);

  const items: MediaAuditItem[] = [];
  const hashGroups: { [hash: string]: Set<string> } = {};

  const processImageSrc = async (questionId: string, src: string) => {
    if (!src || src.trim() === "" || src === "undefined" || src === "null") {
      items.push({
        questionId,
        src,
        type: "invalid",
        isValid: false,
        error: "Empty or null src path",
      });
      return;
    }

    if (src.startsWith("data:")) {
      try {
        const buffer = base64ToArrayBuffer(src);
        const hash = await computeSha256(buffer);
        items.push({
          questionId,
          src,
          type: "embedded",
          isValid: true,
          hash,
        });

        if (!hashGroups[hash]) hashGroups[hash] = new Set();
        hashGroups[hash].add(questionId);
      } catch (err: any) {
        items.push({
          questionId,
          src,
          type: "embedded",
          isValid: false,
          error: `Base64 decoding failed: ${err.message}`,
        });
      }
    } else {
      // CDN or external URL
      try {
        // Use a HEAD request to check availability (fallback to GET if HEAD fails)
        let headRes = await fetch(src, { method: "HEAD" }).catch(() => null);
        if (!headRes || !headRes.ok) {
          headRes = await fetch(src, { method: "GET" }).catch(() => null);
        }

        if (headRes && headRes.ok) {
          // Fetch full body to compute hash
          const getRes = await fetch(src);
          const buffer = await getRes.arrayBuffer();
          const hash = await computeSha256(buffer);

          items.push({
            questionId,
            src,
            type: "cdn",
            isValid: true,
            hash,
          });

          if (!hashGroups[hash]) hashGroups[hash] = new Set();
          hashGroups[hash].add(questionId);
        } else {
          items.push({
            questionId,
            src,
            type: "cdn",
            isValid: false,
            error: `Unreachable: HTTP ${headRes ? headRes.status : "network error"}`,
          });
        }
      } catch (err: any) {
        items.push({
          questionId,
          src,
          type: "cdn",
          isValid: false,
          error: `Fetch request failed: ${err.message}`,
        });
      }
    }
  };

  for (const q of questions) {
    const parser = new DOMParser();
    
    // Extract from note
    if (q.note) {
      const doc = parser.parseFromString(q.note, "text/html");
      const imgs = doc.querySelectorAll("img");
      for (const img of imgs) {
        const src = img.getAttribute("src") || "";
        await processImageSrc(q.id, src);
      }
    }

    // Extract from questionText
    if (q.questionText) {
      const doc = parser.parseFromString(q.questionText, "text/html");
      const imgs = doc.querySelectorAll("img");
      for (const img of imgs) {
        const src = img.getAttribute("src") || "";
        await processImageSrc(q.id, src);
      }
    }
  }

  const embeddedCount = items.filter((x) => x.type === "embedded" && x.isValid).length;
  const cdnCount = items.filter((x) => x.type === "cdn" && x.isValid).length;
  const brokenCount = items.filter((x) => !x.isValid).length;

  const duplicates: { [hash: string]: string[] } = {};
  for (const [hash, qIds] of Object.entries(hashGroups)) {
    if (qIds.size > 1) {
      duplicates[hash] = Array.from(qIds);
    }
  }

  return {
    totalImages: items.length,
    embeddedCount,
    cdnCount,
    brokenCount,
    items,
    duplicates,
  };
}
