/**
 * PhysicsPlugin.ts — Parser Plugin for Physics & Engineering Formulas
 * Wraps formula templates to pre-match mechanics, electricity, optics, thermodynamics, waves, etc.
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";
import { matchPhysicsFormula } from "../physics-formulas";

export class PhysicsPlugin implements ParserPlugin {
  public name = "PhysicsPlugin";
  public priority = 90; // Highest priority to match exact formulas first

  public canParse(input: string): boolean {
    const trimmed = input.trim();
    return trimmed.length > 0 && trimmed.length <= 200;
  }

  public parse(input: string): PluginParseResult | null {
    if (!this.canParse(input)) return null;

    const match = matchPhysicsFormula(input);
    if (match && match.confidence >= 0.8) {
      return {
        latex: match.latex,
        confidence: match.confidence
      };
    }

    return null;
  }
}
