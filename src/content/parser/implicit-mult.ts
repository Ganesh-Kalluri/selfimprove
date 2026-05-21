/**
 * implicit-mult.ts — AST-Aware Implicit Multiplication Engine
 * Traverses the AST and resolves implicit multiplications, such as splitting
 * juxtaposed variables (e.g., "ab" -> "a * b") and inserting multiplication nodes.
 */

import { ASTNode } from "./ast";
import { UNIVERSAL_SYMBOL_REGISTRY, MATH_FUNCTIONS } from "./registry";

/**
 * Splits a multi-character variable string into single variables joined by multiplication.
 * e.g., "ab" -> "a * b", "xyz" -> "x * y * z"
 * If it's a known LaTeX command or Greek symbol name, it's preserved.
 */
export function splitVariableJuxtaposition(name: string): ASTNode {
  if (!name || name.length <= 1) {
    return { type: "VARIABLE", value: name };
  }

  // If it starts with backslash (e.g., \alpha), it is a registry symbol and should not be split
  if (name.startsWith("\\")) {
    return { type: "VARIABLE", value: name };
  }

  // If it's a known function name, don't split it
  if (MATH_FUNCTIONS.has(name.toLowerCase())) {
    return { type: "VARIABLE", value: name };
  }

  // Check if the entire name is in the symbol registry (e.g. Unicode strings)
  if (UNIVERSAL_SYMBOL_REGISTRY[name]) {
    return { type: "VARIABLE", value: name };
  }

  // Split into single-character variables
  let current: ASTNode = { type: "VARIABLE", value: name[0] };
  for (let i = 1; i < name.length; i++) {
    const char = name[i];
    current = {
      type: "BINARY_OP",
      value: "*",
      left: current,
      right: { type: "VARIABLE", value: char }
    };
  }

  return current;
}

/**
 * Recursively processes the AST to resolve implicit multiplications.
 */
export function resolveImplicitMultiplications(node: ASTNode | undefined): ASTNode | undefined {
  if (!node) return undefined;

  // Process children first
  if (node.left) node.left = resolveImplicitMultiplications(node.left);
  if (node.right) node.right = resolveImplicitMultiplications(node.right);
  if (node.operand) node.operand = resolveImplicitMultiplications(node.operand);
  
  if (node.arguments) {
    node.arguments = node.arguments.map(arg => resolveImplicitMultiplications(arg) as ASTNode);
  }
  if (node.children) {
    node.children = node.children.map(child => resolveImplicitMultiplications(child) as ASTNode);
  }
  if (node.rows) {
    node.rows = node.rows.map(row => row.map(cell => resolveImplicitMultiplications(cell) as ASTNode));
  }
  if (node.sub) node.sub = resolveImplicitMultiplications(node.sub);
  if (node.sup) node.sup = resolveImplicitMultiplications(node.sup);
  if (node.degree) node.degree = resolveImplicitMultiplications(node.degree);

  // Apply variable splitting
  if (node.type === "VARIABLE" && node.value) {
    return splitVariableJuxtaposition(node.value);
  }

  return node;
}
