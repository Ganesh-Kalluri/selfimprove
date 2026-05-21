/**
 * BasePlugin.ts — Parser Plugin Interface and Abstract Classes
 */

export interface PluginParseResult {
  latex: string;
  confidence: number; // Score from 0.0 to 1.0
  ast?: any;
}

export interface ParserPlugin {
  name: string;
  priority: number; // Higher numbers run first
  canParse(input: string): boolean;
  parse(input: string): PluginParseResult | null;
}
