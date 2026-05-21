/**
 * ast.ts — AST Definitions & Pratt Parser
 * Defines the Abstract Syntax Tree (AST) structure and implements a Pratt Parser
 * to parse a token stream into an AST.
 */

import { Token, TokenType } from "./tokenizer";
import { TRIGONOMETRIC_FUNCTIONS, UNIVERSAL_SYMBOL_REGISTRY } from "./registry";

export type ASTNodeType =
  | "NUMBER"
  | "VARIABLE"
  | "BINARY_OP"
  | "UNARY_OP"
  | "FUNCTION_CALL"
  | "SCRIPT" // Subscripts & Superscripts
  | "FRACTION"
  | "ROOT"
  | "MATRIX"
  | "QUANTUM"
  | "BLOCK";

export interface ASTNode {
  type: ASTNodeType;
  value?: string;
  left?: ASTNode;
  right?: ASTNode;
  operand?: ASTNode; // For UnaryOp, Root, etc.
  arguments?: ASTNode[]; // For FunctionCall
  children?: ASTNode[]; // For Block
  rows?: ASTNode[][]; // For Matrix
  scriptType?: "super" | "sub" | "both";
  sub?: ASTNode;
  sup?: ASTNode;
  degree?: ASTNode; // For Root
  quantumType?: "bra" | "ket" | "braket" | "braketOp";
}

// Operator Precedences
export enum Precedence {
  LOWEST = 0,
  RELATION = 1, // = , < , > , \le , \ge
  SUM = 2,      // + , -
  PRODUCT = 3,  // * , / , \times , \div , implicit mult
  PREFIX = 4,   // -x , +x , \neg p
  EXPONENT = 5, // ^ , _
  HIGHEST = 6
}

const PRECEDENCE_MAP: { [key: string]: Precedence } = {
  "=": Precedence.RELATION,
  "<": Precedence.RELATION,
  ">": Precedence.RELATION,
  "≤": Precedence.RELATION,
  "≥": Precedence.RELATION,
  "+": Precedence.SUM,
  "-": Precedence.SUM,
  "*": Precedence.PRODUCT,
  "/": Precedence.PRODUCT,
  "×": Precedence.PRODUCT,
  "÷": Precedence.PRODUCT,
  "·": Precedence.PRODUCT,
  "^": Precedence.EXPONENT,
  "_": Precedence.EXPONENT
};

export class PrattParser {
  private tokens: Token[];
  private curIdx: number = 0;

  constructor(tokens: Token[]) {
    // Filter out comments/other tokens if needed, but keep whitespace-sensitive transitions
    // We'll keep WHITESPACE in the token list but skip them during active matches,
    // using them only as indicators for implicit multiplication boundaries where needed.
    this.tokens = tokens.filter(t => t.type !== "WHITESPACE");
  }

  public get curToken(): Token {
    return this.tokens[this.curIdx] || { type: "EOF", value: "", index: -1 };
  }

  private get peekToken(): Token {
    return this.tokens[this.curIdx + 1] || { type: "EOF", value: "", index: -1 };
  }

  private consume(): Token {
    const t = this.curToken;
    this.curIdx++;
    return t;
  }

  private match(type: TokenType, value?: string): boolean {
    if (this.curToken.type !== type) return false;
    if (value !== undefined && this.curToken.value !== value) return false;
    this.consume();
    return true;
  }

  private getPrecedence(token: Token): Precedence {
    if (token.type === "SYMBOL") {
      const sym = UNIVERSAL_SYMBOL_REGISTRY[token.value];
      if (sym && sym.category === "primes") {
        return Precedence.HIGHEST;
      }
    }
    if (token.type === "OPERATOR") {
      return PRECEDENCE_MAP[token.value] || Precedence.LOWEST;
    }
    if (token.type === "SYMBOL") {
      // Check if mapped symbol is a relation/operator
      const sym = UNIVERSAL_SYMBOL_REGISTRY[token.value];
      if (sym) {
        if (sym.role === "relation") return Precedence.RELATION;
        if (sym.role === "operator") {
          if (token.value === "∑" || token.value === "∏" || token.value === "∫" || token.value === "∬" || token.value === "∭" || token.value === "∮" || token.value === "∯" || token.value === "∰") {
            return Precedence.SUM; // large operators act like prefix/sums
          }
          return Precedence.PRODUCT;
        }
      }
    }
    return Precedence.LOWEST;
  }

  /**
   * Main entry point to parse the tokens.
   */
  public parseExpression(precedence: Precedence = Precedence.LOWEST): ASTNode {
    let left = this.parsePrefix();
    if (!left) {
      throw new Error(`Parse error: unexpected token '${this.curToken.value}' at index ${this.curToken.index}`);
    }

    while (precedence < this.getCurPrecedence()) {
      const nextToken = this.curToken;

      // Handle infix operators
      if (nextToken.type === "OPERATOR" || nextToken.type === "SYMBOL") {
        this.consume();
        left = this.parseInfix(left, nextToken);
      } else {
        break;
      }
    }

    return left;
  }

  private getCurPrecedence(): Precedence {
    // Check if we should insert an implicit multiplication before checking normal precedence
    if (this.isImplicitMultTransition()) {
      return Precedence.PRODUCT;
    }
    return this.getPrecedence(this.curToken);
  }

  /**
   * Helper to check if there is an implicit multiplication between the current token and the next token.
   * e.g., "2x", "x y", "π r", "3 sin x", "2 (a+b)", "x √y"
   */
  private isImplicitMultTransition(): boolean {
    const cur = this.curToken;
    if (cur.type === "EOF" || cur.type === "OPERATOR" || cur.type === "MATRIX_DELIM" || cur.type === "COMMA") {
      return false;
    }
    if (cur.type === "BRACKET" && (cur.value === ")" || cur.value === "]" || cur.value === "}")) {
      // After a closing bracket, another expression start implies multiplication: e.g. (a)(b) or (a)x
      const next = this.peekToken;
      return this.isPrefixStartToken(cur);
    }

    // If cur is a prefix-start token (number, variable, symbol, function, open bracket),
    // it can be implicitly multiplied by the previous term.
    return this.isPrefixStartToken(cur);
  }

  private isPrefixStartToken(token: Token): boolean {
    const t = token.type;
    if (t === "NUMBER" || t === "IDENTIFIER" || t === "FUNCTION" || t === "SYMBOL") {
      // Exclude operators masquerading as symbols, but keep Greek letters, constants, roots
      if (token.type === "SYMBOL") {
        const sym = UNIVERSAL_SYMBOL_REGISTRY[token.value];
        if (sym) {
          if (sym.category === "primes") {
            return false;
          }
          if (sym.role === "relation" || token.value === "∑" || token.value === "∏" || token.value === "∫") {
            return false;
          }
        }
      }
      return true;
    }
    if (t === "BRACKET" && (token.value === "(" || token.value === "[" || token.value === "{")) {
      return true;
    }
    return false;
  }

  private parsePrefix(): ASTNode {
    const tok = this.curToken;

    // 1. Numbers
    if (this.match("NUMBER")) {
      const node: ASTNode = { type: "NUMBER", value: tok.value };
      return this.handleImplicitMultSuffix(node);
    }

    // 2. Identifiers / Variables
    if (this.match("IDENTIFIER")) {
      const node: ASTNode = { type: "VARIABLE", value: tok.value };
      return this.handleImplicitMultSuffix(node);
    }

    // 3. Known functions (e.g. sin, cos, ln)
    if (this.match("FUNCTION")) {
      this.consumeWhitespaceIfAny();
      // Functions can have their arguments parenthesized e.g. sin(x) or implicit e.g. sin x
      let args: ASTNode[] = [];
      if (this.curToken.type === "BRACKET" && this.curToken.value === "(") {
        this.consume(); // (
        args.push(this.parseExpression(Precedence.LOWEST));
        if (!this.match("BRACKET", ")")) {
          // Graceful recovery for unclosed bracket
        }
      } else {
        // Parse the single next expression as argument (e.g. sin x)
        args.push(this.parseExpression(Precedence.PREFIX));
      }
      const node: ASTNode = { type: "FUNCTION_CALL", value: tok.value, arguments: args };
      return this.handleImplicitMultSuffix(node);
    }

    // 4. Brackets / Parenthesized Blocks
    if (this.curToken.type === "BRACKET" && (tok.value === "(" || tok.value === "[" || tok.value === "{")) {
      const openChar = tok.value;
      const closeChar = openChar === "(" ? ")" : openChar === "[" ? "]" : "}";
      this.consume(); // Consume open bracket
      const inner = this.parseExpression(Precedence.LOWEST);
      this.match("BRACKET", closeChar); // Consume close bracket (or recover)
      const node: ASTNode = { type: "BLOCK", children: [inner], value: openChar };
      return this.handleImplicitMultSuffix(node);
    }

    // 5. Unary Operators (Prefix operators)
    if (tok.type === "OPERATOR" && (tok.value === "-" || tok.value === "+")) {
      this.consume();
      return {
        type: "UNARY_OP",
        value: tok.value,
        operand: this.parseExpression(Precedence.PREFIX)
      };
    }

    // 6. Universal Registry Symbols / Greek / Roots
    if (this.match("SYMBOL")) {
      // Special check: Square root √
      if (tok.value === "√") {
        this.consumeWhitespaceIfAny();
        let arg: ASTNode;
        if (this.curToken.type === "BRACKET" && this.curToken.value === "(") {
          this.consume(); // (
          arg = this.parseExpression(Precedence.LOWEST);
          this.match("BRACKET", ")");
        } else {
          // Parse a single term as operand (e.g. √2)
          arg = this.parseExpression(Precedence.PREFIX);
        }
        const node: ASTNode = { type: "ROOT", operand: arg };
        return this.handleImplicitMultSuffix(node);
      }

      // Special check: Higher degree roots (∛, ∜)
      if (tok.value === "∛" || tok.value === "∜") {
        const degreeVal = tok.value === "∛" ? "3" : "4";
        this.consumeWhitespaceIfAny();
        let arg: ASTNode;
        if (this.curToken.type === "BRACKET" && this.curToken.value === "(") {
          this.consume(); // (
          arg = this.parseExpression(Precedence.LOWEST);
          this.match("BRACKET", ")");
        } else {
          arg = this.parseExpression(Precedence.PREFIX);
        }
        const node: ASTNode = {
          type: "ROOT",
          operand: arg,
          degree: { type: "NUMBER", value: degreeVal }
        };
        return this.handleImplicitMultSuffix(node);
      }

      // Special check: Primes in prefix position (i.e. no base)
      const sym = UNIVERSAL_SYMBOL_REGISTRY[tok.value];
      if (sym && sym.category === "primes") {
        const node: ASTNode = {
          type: "SCRIPT",
          scriptType: "sup",
          left: undefined,
          sup: { type: "VARIABLE", value: sym.tex || tok.value }
        };
        return this.handleImplicitMultSuffix(node);
      }

      // Dirac Bra/Ket notations: e.g. |ψ>
      if (tok.value === "|") {
        // Try parsing Dirac quantum states
        // Check if next is word, then a bracket like ">" or \rangle
        const next = this.curToken;
        if (next.type === "IDENTIFIER" || next.type === "SYMBOL") {
          this.consume(); // Consume state identifier
          const closeTok = this.curToken;
          if (closeTok.type === "OPERATOR" && closeTok.value === ">") {
            this.consume(); // >
            return {
              type: "QUANTUM",
              quantumType: "ket",
              value: next.value
            };
          }
        }
      }

      // Standard symbol mapping
      const texSymbol = tok.tex || tok.value;
      const node: ASTNode = { type: "VARIABLE", value: texSymbol };
      return this.handleImplicitMultSuffix(node);
    }

    // 7. Matrix Block Parse
    // If we're parsing matrix cell layout in bracket blocks e.g. [1 & 2 \\ 3 & 4]
    // We can detect this if the upcoming elements have & or \\
    // Handled in block/bracket parser or table scraper.

    throw new Error(`Parse error: unexpected prefix token '${tok.value}'`);
  }

  private parseInfix(left: ASTNode, opToken: Token): ASTNode {
    const op = opToken.value;
    const prec = this.getPrecedence(opToken);

    if (opToken.type === "SYMBOL") {
      const sym = UNIVERSAL_SYMBOL_REGISTRY[op];
      if (sym && sym.category === "primes") {
        const primeTex = sym.tex || op;
        const supNode: ASTNode = { type: "VARIABLE", value: primeTex };
        if (left.type === "SCRIPT" && left.scriptType === "sub") {
          return {
            type: "SCRIPT",
            scriptType: "both",
            left: left.left,
            sub: left.sub,
            sup: supNode
          };
        }
        return {
          type: "SCRIPT",
          scriptType: "sup",
          left,
          sup: supNode
        };
      }
    }

    // Exponent and Subscript (Right associative)
    if (op === "^" || op === "_") {
      const right = this.parseExpression(prec);
      // We can group scripts together. e.g. x_1^2
      if (op === "^") {
        if (left.type === "SCRIPT" && left.scriptType === "sub") {
          return {
            type: "SCRIPT",
            scriptType: "both",
            left: left.left,
            sub: left.sub,
            sup: right
          };
        }
        return {
          type: "SCRIPT",
          scriptType: "sup",
          left,
          sup: right
        };
      } else { // op === "_"
        if (left.type === "SCRIPT" && left.scriptType === "sup") {
          return {
            type: "SCRIPT",
            scriptType: "both",
            left: left.left,
            sub: right,
            sup: left.sup
          };
        }
        return {
          type: "SCRIPT",
          scriptType: "sub",
          left,
          sub: right
        };
      }
    }

    // Normal binary operator (Left associative)
    const right = this.parseExpression(prec);
    return {
      type: "BINARY_OP",
      value: opToken.tex || op,
      left,
      right
    };
  }

  /**
   * If there is an implicit multiplication boundary, we inject a BinaryOpNode("*").
   */
  private handleImplicitMultSuffix(left: ASTNode): ASTNode {
    if (this.isImplicitMultTransition()) {
      const right = this.parseExpression(Precedence.PRODUCT);
      return {
        type: "BINARY_OP",
        value: "*",
        left,
        right
      };
    }
    return left;
  }

  private consumeWhitespaceIfAny(): void {
    // Currently tokens constructor filters WHITESPACE, so this is handled.
  }
}

export function parseTokens(tokens: Token[]): ASTNode {
  const parser = new PrattParser(tokens);
  const node = parser.parseExpression();
  if (parser.curToken.type !== "EOF") {
    throw new Error(`Parse error: unconsumed tokens remaining starting at '${parser.curToken.value}'`);
  }
  return node;
}
