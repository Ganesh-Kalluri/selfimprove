/**
 * intelligence.ts — AI and rules-based intelligence agent
 * Provides topic classification, difficulty estimation, duplicate detection,
 * and meta-cognitive study advice based on historical performance profiles.
 */

import { Question, DifficultyRating } from "../common/types";

interface ClassificationRule {
  subtopic: string;
  keywords: RegExp;
}

export class IntelligenceAgent {
  // Predefined keyword-based subtopic rules for core sections
  private quantRules: ClassificationRule[] = [
    {
      subtopic: "Interest (SI/CI)",
      keywords: /\b(simple interest|compound interest|rate of interest|principal|annum)\b/i,
    },
    {
      subtopic: "Profit & Loss",
      keywords:
        /\b(profit|loss|discount|marked price|cost price|selling price|shopkeeper|markup)\b/i,
    },
    {
      subtopic: "Ratio & Proportion",
      keywords: /\b(ratio|proportion|proportional|divide in ratio)\b/i,
    },
    { subtopic: "Percentages", keywords: /\b(percent|percentage|fraction to percent)\b/i },
    {
      subtopic: "Time & Work",
      keywords: /\b(time and work|efficiency|completed a job|alone can do|wages|men and women)\b/i,
    },
    {
      subtopic: "Speed, Time & Distance",
      keywords:
        /\b(speed|distance|train|boat|stream|kilometer|mile|relative speed|average speed)\b/i,
    },
    {
      subtopic: "Averages",
      keywords: /\b(average|mean|arithmetic mean|average weight|average age)\b/i,
    },
    {
      subtopic: "Algebra",
      keywords: /\b(algebra|quadratic|equation|polynomial|solve for x|coefficients|roots)\b/i,
    },
    {
      subtopic: "Geometry & Mensuration",
      keywords:
        /\b(area|volume|triangle|circle|cylinder|sphere|cone|perimeter|rectangle|mensuration|geometry|hypotenuse)\b/i,
    },
    {
      subtopic: "Probability & Combinatorics",
      keywords:
        /\b(probability|permutation|combination|dice|cards|bag containing|balls|factorial)\b/i,
    },
    {
      subtopic: "Number System",
      keywords: /\b(number system|prime|divisible|lcm|hcf|factors|divisibility|digit|remainder)\b/i,
    },
    {
      subtopic: "Data Interpretation",
      keywords: /\b(bar chart|line graph|pie chart|table shows|data interpretation|histogram)\b/i,
    },
  ];

  private reasoningRules: ClassificationRule[] = [
    {
      subtopic: "Blood Relations",
      keywords:
        /\b(blood relation|mother|father|son|daughter|brother|sister|uncle|aunt|nephew|niece|cousin|wife|husband)\b/i,
    },
    {
      subtopic: "Syllogisms",
      keywords:
        /\b(syllogism|statement and conclusion|all A are B|some B are C|no C is D|conclusions follow)\b/i,
    },
    {
      subtopic: "Coding-Decoding",
      keywords: /\b(coded as|written as in that code|coding|decoding|cipher)\b/i,
    },
    {
      subtopic: "Seating Arrangements",
      keywords:
        /\b(seating|circular table|facing center|row arrangement|facing north|facing south|linear arrangement)\b/i,
    },
    {
      subtopic: "Direction Sense",
      keywords:
        /\b(direction|north|south|east|west|left turn|right turn|facing direction|shadow)\b/i,
    },
    {
      subtopic: "Series & Sequences",
      keywords:
        /\b(missing number|next term|series|sequence|wrong term in the series|alphabetical series)\b/i,
    },
    {
      subtopic: "Puzzles",
      keywords:
        /\b(puzzle|floor puzzle|box puzzle|stack of boxes|days of week puzzle|schedule puzzle)\b/i,
    },
  ];

  private englishRules: ClassificationRule[] = [
    {
      subtopic: "Vocabulary",
      keywords:
        /\b(synonym|antonym|homophone|one-word substitute|idiom|phrase meaning|spelling error|correctly spelled)\b/i,
    },
    {
      subtopic: "Grammar & Error Detection",
      keywords:
        /\b(spotting error|error detection|preposition|subject-verb agreement|conjunction|tense|active voice|passive voice|direct speech|indirect speech)\b/i,
    },
    { subtopic: "Cloze Test", keywords: /\b(cloze|fill in the blank|appropriate word to fill)\b/i },
    {
      subtopic: "Reading Comprehension",
      keywords:
        /\b(reading comprehension|passage|according to the passage|author's tone|primary purpose of passage)\b/i,
    },
    {
      subtopic: "Para-jumbles",
      keywords:
        /\b(jumbled|sentence rearrangement|order of sentences|para-jumble|coherent paragraph)\b/i,
    },
  ];

  /**
   * Evaluates user time against average time to classify difficulty level.
   */
  public estimateDifficulty(userSecs: number | null, avgSecs: number | null): DifficultyRating {
    if (userSecs === null || avgSecs === null || avgSecs === 0) {
      return "Medium";
    }
    const ratio = userSecs / avgSecs;
    if (ratio < 0.6) return "Easy";
    if (ratio <= 1.4) return "Medium";
    return "Hard";
  }

  /**
   * Dynamically auto-classifies the subtopic based on raw text contents and section context.
   */
  public classifyTopic(questionText: string, section: string): string {
    const cleanText = questionText.replace(/<[^>]+>/g, " "); // Strip tags for token checks
    let rules: ClassificationRule[] = [];

    const normSec = section.toLowerCase();
    if (normSec.includes("quant") || normSec.includes("math") || normSec.includes("numerical")) {
      rules = this.quantRules;
    } else if (
      normSec.includes("reason") ||
      normSec.includes("logic") ||
      normSec.includes("mental")
    ) {
      rules = this.reasoningRules;
    } else if (
      normSec.includes("english") ||
      normSec.includes("verbal") ||
      normSec.includes("lang")
    ) {
      rules = this.englishRules;
    }

    for (const rule of rules) {
      if (rule.keywords.test(cleanText)) {
        return rule.subtopic;
      }
    }

    // Secondary search across ALL rules if section rule did not match
    const allRules = [...this.quantRules, ...this.reasoningRules, ...this.englishRules];
    for (const rule of allRules) {
      if (rule.keywords.test(cleanText)) {
        return rule.subtopic;
      }
    }

    return "General";
  }

  /**
   * Compares a question's normalized text against cached store values to verify duplicates.
   */
  public isSemanticDuplicate(newText: string, existingQuestions: Question[]): boolean {
    const normalize = (txt: string) =>
      txt
        .replace(/<[^>]+>/g, "") // Strip HTML tags
        .replace(/\s+/g, "") // Strip all whitespace
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, "") // Strip punctuation
        .toLowerCase();

    const cleanNew = normalize(newText);
    if (!cleanNew || cleanNew.length < 15) return false; // Prevent empty/short junk strings matching

    // Check matches
    return existingQuestions.some((q) => {
      const cleanExisting = normalize(q.questionText);
      // Perfect match or very high similarity
      return (
        cleanExisting === cleanNew ||
        cleanExisting.includes(cleanNew) ||
        cleanNew.includes(cleanExisting)
      );
    });
  }

  /**
   * Central Intelligence Advisory Engine
   * Renders meta-cognitive learning guidance tailored to performance logs.
   */
  public generateMetaCognitiveAdvice(questions: Question[]): {
    advice: string;
    focusAreas: string[];
    performanceScore: number;
  } {
    const attempted = questions.filter((q) => q.status !== "Unattempted");
    const correct = attempted.filter((q) => q.status === "Correct");
    const incorrect = attempted.filter((q) => q.status === "Incorrect");

    if (attempted.length === 0) {
      return {
        advice:
          "Welcome! Start practicing mock questions on Testbook. MCTracker will automatically analyze your pace and error behaviors to generate recommendations.",
        focusAreas: ["No data yet"],
        performanceScore: 100,
      };
    }

    const accuracy = Math.round((correct.length / attempted.length) * 100);

    // Compute Tag aggregates
    const tagCount = { C: 0, S: 0, A: 0, G: 0 };
    for (const q of incorrect) {
      const tag = q.errorTag;
      if (tag && tag in tagCount) {
        tagCount[tag as keyof typeof tagCount]++;
      }
    }

    // Find section breakdowns
    const sectionStats: { [key: string]: { total: number; wrong: number } } = {};
    for (const q of questions) {
      const sec = q.section || "General";
      if (!sectionStats[sec]) {
        sectionStats[sec] = { total: 0, wrong: 0 };
      }
      sectionStats[sec].total++;
      if (q.status === "Incorrect") {
        sectionStats[sec].wrong++;
      }
    }

    // Focus Area selections
    const focusAreas: string[] = [];
    const sortedSections = Object.entries(sectionStats).sort((a, b) => b[1].wrong - a[1].wrong);
    if (sortedSections.length > 0 && sortedSections[0][1].wrong > 0) {
      focusAreas.push(`${sortedSections[0][0]} (${sortedSections[0][1].wrong} mistakes)`);
    }

    // Analyze velocity characteristics
    const tooFastIncorrect = incorrect.filter(
      (q) => q.speedClassification && q.speedClassification.includes("On Time but Incorrect")
    );
    const slowIncorrect = incorrect.filter(
      (q) => q.speedClassification && q.speedClassification.includes("Slow")
    );

    // Render tailor-made advisors
    let advice = "";
    if (accuracy >= 85) {
      advice =
        "Superb job! You maintain an elite accuracy profile (>85%). Focus on timing consistency. Attempt advanced level questions to stretch your boundaries.";
    } else {
      const cCount = tagCount.C;
      const sCount = tagCount.S;

      const totalIncorrectCount = incorrect.length || 1;
      const sillySlipPercent = Math.round((sCount / totalIncorrectCount) * 100);
      const conceptGapPercent = Math.round((cCount / totalIncorrectCount) * 100);

      if (sillySlipPercent >= 40) {
        advice = `Caution! Over ${sillySlipPercent}% of your errors are Silly Slips (S). This indicates you have the concept down, but rushing or attention loss causes errors. Try spending 10% more time double-checking calculations before submitting.`;
        focusAreas.push("Pacing & Calculation Review");
      } else if (conceptGapPercent >= 40) {
        advice = `Concept Alert! ${conceptGapPercent}% of errors are marked as Concept Gaps (C). Repeating drills will not help until you review the underlying theory. Pause testing, review basic formulas and notes for your weakest section, and perform slow, non-timed exercises.`;
        focusAreas.push("Theoretical Revision");
      } else if (tooFastIncorrect.length > attempted.length * 0.2) {
        advice =
          "Velocity Trap! You are attempting questions much faster than average but getting them incorrect. Slow down! Quality outweighs speed in competitive prep. Try to stay within 85-100% of average solve times.";
        focusAreas.push("Pacing Calibration");
      } else if (slowIncorrect.length > attempted.length * 0.2) {
        advice =
          "Latency Issue! You are spending excessive time on difficult questions only to get them incorrect. Set a hard threshold: if a question remains unresolved at 1.5x of the average time, tag it for review and move on.";
        focusAreas.push("Time Boxing Drill");
      } else {
        advice =
          "Balanced Profile. Your errors are evenly distributed. Keep working on tagging your mistakes correctly (Concept vs. Silly) so we can narrow down your customized cognitive plan.";
      }
    }

    // Calculate score
    const performanceScore = Math.max(
      10,
      Math.min(100, Math.round(accuracy - tagCount.G * 5 - tagCount.A * 2))
    );

    return {
      advice,
      focusAreas: focusAreas.length > 0 ? focusAreas : ["General Practice"],
      performanceScore,
    };
  }
}

export const intelligence = new IntelligenceAgent();
