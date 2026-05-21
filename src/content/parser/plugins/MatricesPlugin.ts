/**
 * MatricesPlugin.ts — Parser Plugin for Matrix & Determinant Notations
 * Handles matrix bracket formatting, determinants, grid splits.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";

export class MatricesPlugin implements ParserPlugin {
  public name = "MatricesPlugin";
  public priority = 85;

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    // Recognizes bracket rows e.g. [[1,2],[3,4]] or [1, 2; 3, 4]
    return (
      (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
      trimmed.includes(";") ||
      /matrix|det|pmatrix|bmatrix/i.test(trimmed)
    );
  }

  public parse(input: string): PluginParseResult | null {
    const trimmed = input.trim();
    if (!this.canParse(trimmed)) return null;

    // Handles standard matrix row grid splits e.g. [1, 2; 3, 4]
    const gridRegex = /^\[\s*([^;]+)\s*;\s*([^\]]+)\s*\]$/;
    const gridMatch = trimmed.match(gridRegex);
    if (gridMatch) {
      const row1 = gridMatch[1].split(/,/).map(x => x.trim()).join(" & ");
      const row2 = gridMatch[2].split(/,/).map(x => x.trim()).join(" & ");
      return {
        latex: `\\begin{pmatrix} ${row1} \\\\ ${row2} \\end{pmatrix}`,
        confidence: 0.95
      };
    }

    return null;
  }
}
