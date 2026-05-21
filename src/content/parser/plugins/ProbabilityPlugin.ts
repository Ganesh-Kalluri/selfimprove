/**
 * ProbabilityPlugin.ts — Parser Plugin for Probability & Combinatorics Notations
 * Handles permutations, combinations (nCr), conditional probability.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";

export class ProbabilityPlugin implements ParserPlugin {
  public name = "ProbabilityPlugin";
  public priority = 75;

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    // Checks permutation flags: P(A|B), nCr, nPr
    return (
      /P\([^)]+\|[^)]+\)|[0-9]+C[0-9]+|[0-9]+P[0-9]+|nCr|nPr/i.test(trimmed)
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Matches standard conditional probability P(A|B)
    const probRegex = /^P\(\s*([A-Za-z0-9]+)\s*\|\s*([A-Za-z0-9]+)\s*\)$/i;
    const probMatch = trimmed.match(probRegex);
    if (probMatch) {
      return {
        latex: `P(${probMatch[1]} \\mid ${probMatch[2]})`,
        confidence: 0.95
      };
    }

    // Matches combination nCr formats e.g. 5C2
    const ncrRegex = /^([0-9]+)C([0-9]+)$/i;
    const ncrMatch = trimmed.match(ncrRegex);
    if (ncrMatch) {
      return {
        latex: `{}^{${ncrMatch[1]}}\\text{C}_{${ncrMatch[2]}}`,
        confidence: 0.95
      };
    }

    // Matches permutation nPr formats e.g. 5P2
    const nprRegex = /^([0-9]+)P([0-9]+)$/i;
    const nprMatch = trimmed.match(nprRegex);
    if (nprMatch) {
      return {
        latex: `{}^{${nprMatch[1]}}\\text{P}_{${nprMatch[2]}}`,
        confidence: 0.95
      };
    }

    return null;
  }
}
