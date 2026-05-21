/**
 * latex-gen.ts — LaTeX Code Generator
 * Converts a mathematical/physics AST back into clean, high-fidelity LaTeX.
 */

import { ASTNode } from "./ast";

/**
 * Checks if a node represents a raw number.
 */
function isNumberNode(node: ASTNode): boolean {
  return node.type === "NUMBER";
}

/**
 * Checks if a node represents a tall expression that requires dynamic sizing.
 */
function isTallNode(node: ASTNode | undefined): boolean {
  if (!node) return false;
  if (node.type === "FRACTION" || node.type === "ROOT" || node.type === "MATRIX") {
    return true;
  }
  if (node.type === "BINARY_OP") {
    if (node.value === "/") return true;
    return isTallNode(node.left) || isTallNode(node.right);
  }
  if (node.type === "UNARY_OP") {
    return isTallNode(node.operand);
  }
  if (node.type === "VARIABLE") {
    const val = node.value || "";
    return (
      val.includes("\\sum") ||
      val.includes("\\prod") ||
      val.includes("\\int") ||
      val.includes("\\iint") ||
      val.includes("\\iiint") ||
      val.includes("\\oint") ||
      val.includes("\\oiint") ||
      val.includes("\\oiiint") ||
      val === "∑" ||
      val === "∏" ||
      val === "∫" ||
      val === "∬" ||
      val === "∭" ||
      val === "∮" ||
      val === "∯" ||
      val === "∰"
    );
  }
  if (node.type === "BLOCK" && node.children) {
    return node.children.some(isTallNode);
  }
  if (node.type === "SCRIPT") {
    return isTallNode(node.left) || isTallNode(node.sub) || isTallNode(node.sup);
  }
  if (node.type === "FUNCTION_CALL" && node.arguments) {
    return node.arguments.some(isTallNode);
  }
  return false;
}

/**
 * Compiles an AST node into its LaTeX string representation.
 */
export function generateLatex(node: ASTNode | undefined): string {
  if (!node) return "";

  switch (node.type) {
    case "NUMBER":
      return node.value || "";

    case "VARIABLE": {
      const val = node.value || "";
      // If it starts with backslash, it is already a LaTeX command
      if (val.startsWith("\\")) {
        return val;
      }
      // If single letter variable, we just return it
      return val;
    }

    case "BINARY_OP": {
      const op = node.value || "";
      const leftStr = generateLatex(node.left);
      const rightStr = generateLatex(node.right);

      if (op === "*") {
        // Smart formatting for multiplication
        if (node.left && isNumberNode(node.left) && node.right && isNumberNode(node.right)) {
          return `${leftStr} \\cdot ${rightStr}`;
        }
        // If the right side is a block/argument (starts with { or [), no space is needed
        if (rightStr.startsWith("{") || rightStr.startsWith("[")) {
          return `${leftStr}${rightStr}`;
        }
        // If multiplying variable by variable, space is sufficient
        return `${leftStr} ${rightStr}`;
      }

      if (op === "/") {
        return `\\frac{${leftStr}}{${rightStr}}`;
      }

      // Add padding around relations and operators
      const paddedOps = new Set(["=", "<", ">", "≤", "≥", "+", "-", "≈", "≡", "∝", "±", "∓"]);
      if (paddedOps.has(op)) {
        return `${leftStr} ${op} ${rightStr}`;
      }

      return `${leftStr}${op}${rightStr}`;
    }

    case "UNARY_OP": {
      const op = node.value || "";
      const operandStr = generateLatex(node.operand);
      if (op === "\\neg") {
        return `\\neg ${operandStr}`;
      }
      return `${op}${operandStr}`;
    }

    case "FUNCTION_CALL": {
      const funcName = node.value || "";
      const argsStr = node.arguments ? node.arguments.map(generateLatex).join(", ") : "";
      // Known functions get a backslash (e.g. \sin, \cos, \ln)
      return `\\${funcName}{${argsStr}}`;
    }

    case "SCRIPT": {
      const getScriptStr = (scriptNode: ASTNode | undefined) => {
        if (!scriptNode) return "";
        const str = generateLatex(scriptNode);
        if (scriptNode.type === "BLOCK" && scriptNode.value === "{") {
          return str;
        }
        return `{${str}}`;
      };

      const wrapBase = (baseNode: ASTNode | undefined) => {
        if (!baseNode) return "";
        const str = generateLatex(baseNode);
        if (baseNode.type === "VARIABLE" || baseNode.type === "NUMBER" || baseNode.type === "BLOCK") {
          return str;
        }
        return `{${str}}`;
      };

      const baseStr = wrapBase(node.left);
      const subStr = getScriptStr(node.sub);
      const supStr = getScriptStr(node.sup);

      if (node.scriptType === "both") {
        return `${baseStr}_${subStr}^${supStr}`;
      } else if (node.scriptType === "sub") {
        return `${baseStr}_${subStr}`;
      } else {
        return `${baseStr}^${supStr}`;
      }
    }

    case "ROOT": {
      const operandStr = generateLatex(node.operand);
      const degStr = node.degree ? generateLatex(node.degree) : "";
      if (degStr) {
        return `\\sqrt[${degStr}]{${operandStr}}`;
      }
      return `\\sqrt{${operandStr}}`;
    }

    case "BLOCK": {
      const openBr = node.value || "(";
      const closeBr = openBr === "(" ? ")" : openBr === "[" ? "]" : "}";
      
      const innerStr = node.children ? node.children.map(generateLatex).join("") : "";

      if (openBr === "{") {
        return `{${innerStr}}`;
      }

      const tall = node.children ? node.children.some(isTallNode) : false;

      if (tall) {
        let latexOpen = `\\left${openBr}`;
        let latexClose = `\\right${closeBr}`;
        return `${latexOpen}${innerStr}${latexClose}`;
      } else {
        return `${openBr}${innerStr}${closeBr}`;
      }
    }

    case "MATRIX": {
      const matrixType = node.value || "matrix"; // matrix, pmatrix, bmatrix, etc.
      const rowsStr = node.rows
        ? node.rows.map(row => row.map(generateLatex).join(" & ")).join(" \\\\ ")
        : "";
      return `\\begin{${matrixType}} ${rowsStr} \\end{${matrixType}}`;
    }

    case "QUANTUM": {
      const qType = node.quantumType || "ket";
      const val = node.value || "";
      if (qType === "ket") {
        return `\\left| ${val} \\right\\rangle`;
      } else if (qType === "bra") {
        return `\\left\\langle ${val} \\right|`;
      } else if (qType === "braket") {
        // Expected value is "psi|phi" -> split
        const parts = val.split("|");
        return `\\left\\langle ${parts[0]} \\middle| ${parts[1] || ""} \\right\\rangle`;
      } else {
        const parts = val.split("|");
        return `\\left\\langle ${parts[0]} \\middle| ${parts[1] || ""} \\middle| ${parts[2] || ""} \\right\\rangle`;
      }
    }

    default:
      return "";
  }
}
