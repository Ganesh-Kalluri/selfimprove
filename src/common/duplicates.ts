/**
 * duplicates.ts — Shared Duplicate Matching Utilities for MCTracker
 */

import { Question } from "./types";

export function normalizeForDupCheck(txt: string | null | undefined): string {
  if (!txt) return "";
  return txt
    .replace(/<[^>]+>/g, "") // Strip HTML tags
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ""); // Keep only alphanumeric characters
}

function get3Grams(str: string): Set<string> {
  const grams = new Set<string>();
  if (str.length < 3) {
    if (str.length > 0) grams.add(str);
    return grams;
  }
  for (let i = 0; i <= str.length - 3; i++) {
    grams.add(str.substring(i, i + 3));
  }
  return grams;
}

export function calculateJaccardSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 1.0;
  if (!str1 || !str2) return 0.0;
  
  const grams1 = get3Grams(str1);
  const grams2 = get3Grams(str2);
  
  let intersectionSize = 0;
  for (const g of grams1) {
    if (grams2.has(g)) {
      intersectionSize++;
    }
  }
  
  const unionSize = grams1.size + grams2.size - intersectionSize;
  if (unionSize === 0) return 0.0;
  return intersectionSize / unionSize;
}

export function checkFuzzyMatch(cleanNew: string, cleanExisting: string): boolean {
  if (cleanNew === cleanExisting) return true;
  if (cleanNew.includes(cleanExisting) || cleanExisting.includes(cleanNew)) return true;

  // Jaccard 3-gram similarity
  const overallSimilarity = calculateJaccardSimilarity(cleanNew, cleanExisting);
  if (overallSimilarity >= 0.72) return true;

  // Trailing stem check: compare last 60 chars of the normalized question stem
  if (cleanNew.length >= 60 && cleanExisting.length >= 60) {
    const trailingNew = cleanNew.slice(-60);
    const trailingExisting = cleanExisting.slice(-60);
    const trailingSimilarity = calculateJaccardSimilarity(trailingNew, trailingExisting);
    if (trailingSimilarity >= 0.80 && overallSimilarity >= 0.50) {
      return true;
    }
  }

  return false;
}

function extractImageSrcs(html: string | null | undefined): string[] {
  if (!html) return [];
  const srcs: string[] = [];
  const imgRegex = /<img[^>]+src=["']([^"']*)["']/gi;
  let match;
  while ((match = imgRegex.exec(html)) !== null) {
    const src = match[1]?.trim();
    if (src) {
      srcs.push(src);
    }
  }
  return srcs;
}

export function getQuestionImages(q: { questionText?: string; note?: string }): string[] {
  const images = [
    ...extractImageSrcs(q.questionText),
    ...extractImageSrcs(q.note),
  ];
  return Array.from(new Set(images)).filter(Boolean);
}

export function hasIdenticalImages(q1Images: string[], q2Images: string[]): boolean {
  if (q1Images.length === 0 || q2Images.length === 0) return false;
  if (q1Images.length !== q2Images.length) return false;
  const sorted1 = [...q1Images].sort();
  const sorted2 = [...q2Images].sort();
  return sorted1.every((src, idx) => src === sorted2[idx]);
}

/**
 * Dynamically marks which questions have actual duplicates (i.e. another record in the list is a duplicate).
 * Performs a highly optimized pairwise comparison.
 */
export function markDynamicDuplicates(questions: Question[]): Question[] {
  const normalizedList = questions.map(q => ({
    id: q.id,
    cleanText: normalizeForDupCheck(q.questionText || ""),
    images: getQuestionImages(q)
  }));

  const duplicateIds = new Set<string>();

  for (let i = 0; i < questions.length; i++) {
    const q1 = normalizedList[i];
    for (let j = i + 1; j < questions.length; j++) {
      const q2 = normalizedList[j];
      
      let isDup = false;

      // 1. Check identical image lists
      if (q1.images.length > 0 && hasIdenticalImages(q1.images, q2.images)) {
        // If they have identical images, they are duplicates if their texts also match,
        // or if one of the texts is too short to compare reliably.
        if (q1.cleanText.length < 15 || q2.cleanText.length < 15) {
          isDup = true;
        } else if (checkFuzzyMatch(q1.cleanText, q2.cleanText)) {
          isDup = true;
        }
      }
      // 2. Fuzzy text matching with length-based optimizations to avoid heavy Jaccard overhead
      else if (q1.cleanText.length >= 15 && q2.cleanText.length >= 15) {
        const len1 = q1.cleanText.length;
        const len2 = q2.cleanText.length;
        const minLen = Math.min(len1, len2);
        const maxLen = Math.max(len1, len2);

        // Optimization: Jaccard overall similarity cannot exceed minLen/maxLen.
        // The fuzzy matcher requires at least 0.50 overall similarity (even for trailing stem check).
        if (maxLen > 0 && (minLen / maxLen) >= 0.50) {
          if (checkFuzzyMatch(q1.cleanText, q2.cleanText)) {
            isDup = true;
          }
        }
      }

      if (isDup) {
        duplicateIds.add(q1.id);
        duplicateIds.add(q2.id);
      }
    }
  }

  return questions.map(q => ({
    ...q,
    isDuplicate: duplicateIds.has(q.id)
  }));
}
