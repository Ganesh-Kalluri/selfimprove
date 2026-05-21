/**
 * cache.ts — AST & LaTeX Caching
 * Implements a Least Recently Used (LRU) cache to prevent redundant parsing and compilation.
 */

export class LRUCache<K, V> {
  private capacity: number;
  private cache: Map<K, V> = new Map();

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  public get(key: K): V | undefined {
    if (!this.cache.has(key)) return undefined;
    
    // Refresh item position in Map to mark it as most recently used
    const val = this.cache.get(key)!;
    this.cache.delete(key);
    this.cache.set(key, val);
    return val;
  }

  public set(key: K, value: V): void {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.capacity) {
      // Remove the oldest (first key in iteration)
      const firstKey = this.cache.keys().next().value;
      if (firstKey !== undefined) {
        this.cache.delete(firstKey);
      }
    }
    this.cache.set(key, value);
  }

  public clear(): void {
    this.cache.clear();
  }

  public get size(): number {
    return this.cache.size;
  }
}

// Instantiate global caches for AST and LaTeX outputs
export const astCache = new LRUCache<string, any>(1000);
export const latexCache = new LRUCache<string, string>(1000);
export const renderCache = new LRUCache<string, boolean>(1000);
