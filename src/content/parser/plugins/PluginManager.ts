/**
 * PluginManager.ts — Orchestrates Parser Plugins and Resolves Best Matches
 */

import { ParserPlugin, PluginParseResult } from "./BasePlugin";
import { AlgebraPlugin } from "./AlgebraPlugin";
import { CalculusPlugin } from "./CalculusPlugin";
import { ChemistryPlugin } from "./ChemistryPlugin";
import { VectorsPlugin } from "./VectorsPlugin";
import { MatricesPlugin } from "./MatricesPlugin";
import { ProbabilityPlugin } from "./ProbabilityPlugin";
import { PhysicsPlugin } from "./PhysicsPlugin";
import { logger } from "../../../common/logger";

export class PluginManager {
  private plugins: ParserPlugin[] = [];

  constructor() {
    this.registerDefaultPlugins();
  }

  /**
   * Registers default parsing plugins.
   */
  private registerDefaultPlugins(): void {
    this.registerPlugin(new PhysicsPlugin());
    this.registerPlugin(new AlgebraPlugin());
    this.registerPlugin(new CalculusPlugin());
    this.registerPlugin(new ChemistryPlugin());
    this.registerPlugin(new VectorsPlugin());
    this.registerPlugin(new MatricesPlugin());
    this.registerPlugin(new ProbabilityPlugin());
  }

  /**
   * Registers a single parser plugin.
   */
  public registerPlugin(plugin: ParserPlugin): void {
    this.plugins.push(plugin);
    // Keep plugins sorted by priority descending
    this.plugins.sort((a, b) => b.priority - a.priority);
    logger.debug("PLUGIN_MANAGER", `Registered plugin: ${plugin.name} (Priority: ${plugin.priority})`);
  }

  /**
   * Runs the plugin pipeline, returning the result with the highest confidence score.
   */
  public parseWithPlugins(input: string): PluginParseResult | null {
    let bestResult: PluginParseResult | null = null;

    for (const plugin of this.plugins) {
      try {
        if (plugin.canParse(input)) {
          const res = plugin.parse(input);
          if (res && res.confidence > 0.0) {
            logger.debug("PLUGIN_MANAGER", `Plugin ${plugin.name} successfully parsed: "${input}" with confidence ${res.confidence}`);
            if (!bestResult || res.confidence > bestResult.confidence) {
              bestResult = res;
            }
          }
        }
      } catch (err: any) {
        logger.error("PLUGIN_MANAGER", `Plugin ${plugin.name} crashed while parsing: "${input}"`, err?.message);
      }
    }

    return bestResult;
  }
}

export const pluginManager = new PluginManager();
