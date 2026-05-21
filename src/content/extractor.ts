/**
 * extractor.ts — Compatibility export wrapper for domain-based extractor modules
 */

import { questionExtractionService } from "./extractor/QuestionExtractionService";
import { classifySpeed as speed, parseTimeToSeconds as parseTime } from "./extractor/ExtractorService";
import { getQuestionCandidateDiagnostics as matchDiag } from "./extractor/HeuristicMatcher";

export const scrapeCurrentQuestion = () => questionExtractionService.extract();
export const classifySpeed = speed;
export const parseTimeToSeconds = parseTime;
export const getQuestionCandidateDiagnostics = matchDiag;
export { extractorService } from "./extractor/ExtractorService";
