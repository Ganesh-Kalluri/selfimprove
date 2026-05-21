/**
 * types.ts — Meta-Cognitive Tracker
 * Shared TypeScript interfaces and types.
 */

export type QuestionStatus = "Correct" | "Incorrect" | "Unattempted";
export type ErrorTag = "C" | "S" | "A" | "G" | null;
export type DifficultyRating = "Easy" | "Medium" | "Hard";

export interface Question {
  id: string;
  savedAt: string;
  date: string;
  questionText: string;
  userAnswer: string;
  correctAnswer: string;
  rawUserTime: string | null;
  rawAvgTime: string | null;
  userTimeSecs: number | null;
  avgTimeSecs: number | null;
  status: QuestionStatus;
  speedClassification: string;
  section: string;
  topic: string;
  errorTag: ErrorTag;
  note: string;
  pageUrl: string;
  pageTitle: string;
  difficulty?: DifficultyRating;
  isDuplicate?: boolean;
  solution?: string;
}

export interface QuestionFilters {
  status?: QuestionStatus[];
  section?: string;
  errorTag?: ErrorTag;
  date?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface WellbeingConfig {
  enabled: boolean;
  hydrationIntervalMins: number;
  postureIntervalMins: number;
  eyeBreakIntervalMins: number;
  maxDailyMins: number;
}

export interface Settings {
  sections: string[];
  autoScrapeEnabled?: boolean;
  debugMode?: boolean;
  wellbeing?: WellbeingConfig;
}

export interface DailyAnalytics {
  date: string;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracyPercent: number;
}

export interface SectionBreakdown {
  [sectionName: string]: {
    correct: number;
    incorrect: number;
    unattempted: number;
    total: number;
  };
}

export interface TagFrequency {
  C: number;
  S: number;
  A: number;
  G: number;
  None: number;
}

export interface AnalyticsPayload {
  daily: DailyAnalytics;
  sectionBreakdown: SectionBreakdown;
  tagFrequency: TagFrequency;
  trend: DailyAnalytics[];
}

export interface ScraperResponse {
  success: boolean;
  data?: Partial<Question>;
  error?: string;
}

export interface TelemetryLog {
  id: string;
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR" | "DEBUG";
  module: string;
  message: string;
  details?: string;
}

export interface SelectorWeight {
  selector: string;
  successCount: number;
  failCount: number;
  confidence: number;
}

// ─── New v2 Types ─────────────────────────────────────────────────────────────

/** Metadata block included in .mctdb export files */
export interface DBMetadata {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  totalQuestions: number;
  checksum?: string;
}

/** Atomic change log entry for audit trail */
export interface ChangelogEntry {
  id: string;
  timestamp: string;
  questionId: string;
  changeType: "created" | "updated" | "deleted";
  previousState?: Partial<Question>;
}

/** Full database backup snapshot */
export interface BackupSnapshot {
  id: string;
  createdAt: string;
  questionCount: number;
  questions: Question[];
  settings: Settings;
  triggeredBy: "manual" | "pre-clear" | "pre-import" | "scheduled";
  label?: string;
}

/** Single dashboard usage session */
export interface ScreenSession {
  id: string;
  startTime: string;
  endTime: string | null;
  activeSeconds: number;
  date: string;
}

/** Result of a database import operation */
export interface ImportResult {
  success: boolean;
  imported: number;
  skipped: number;
  errors: string[];
  conflicts: ConflictRecord[];
  durationMs: number;
}

/** A single conflict between an incoming and existing question */
export interface ConflictRecord {
  incoming: Question;
  existing: Question;
  resolution?: "skip" | "overwrite" | "keep-both";
}

/** Full database health audit report */
export interface HealthReport {
  totalQuestions: number;
  duplicateIds: string[];
  brokenImageRefs: string[];
  missingFields: { id: string; fields: string[] }[];
  score: number;
  checkedAt: string;
}

/** Paginated query result wrapper */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** Image validation result for media restore pipeline */
export interface ImageValidationResult {
  src: string;
  status: "valid" | "broken" | "cdn" | "embedded" | "unknown";
  hash: string;
  questionId: string;
}

/** Summary report for all images in the database */
export interface MediaReport {
  total: number;
  valid: number;
  broken: number;
  cdn: number;
  embedded: number;
  duplicates: number;
  brokenRefs: ImageValidationResult[];
}
