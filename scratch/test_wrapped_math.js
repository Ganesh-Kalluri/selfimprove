function autoWrapMath(text) {
  if (!text) return "";
  // Split text by HTML tags and already wrapped math blocks to avoid touching them
  const parts = text.split(/(<\/?[a-zA-Z0-9]+(?:\s+[^>]*)?>|\$[^\$]+\$)/g);
  const MATH_WORDS = new Set([
    "sin", "cos", "tan", "cot", "sec", "cosec", "log", "ln", "lim", "det", 
    "mod", "max", "min", "deg", "div", "exp", "e"
  ]);
  const ENGLISH_SINGLE_LETTERS = new Set(["a", "A", "I"]);

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if ((part.startsWith("<") && part.endsWith(">")) || (part.startsWith("$") && part.endsWith("$"))) {
      continue;
    }

    const tokens = [];
    let lastIndex = 0;
    const regex = /\\(?:[a-zA-Z]+|.)(?:\{[^{}]*\})*|\^\{[^{}]*\}|\_\{[^{}]*\}|\^[a-zA-Z0-9]|\_[a-zA-Z0-9]|&[a-zA-Z0-9#]+;|[0-9]+(?:\.[0-9]+)?|[+\-*/=<>~≈≡∝±∓]|[a-zA-Z]+/g;
    let match;
    while ((match = regex.exec(part)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ type: "other", text: part.slice(lastIndex, match.index) });
      }
      const tokText = match[0];
      let type = "word";
      if (tokText.startsWith("\\") || tokText.startsWith("^") || tokText.startsWith("_")) {
        type = "latex";
      } else if (tokText.startsWith("&")) {
        type = "entity";
      } else if (/^[0-9]/.test(tokText)) {
        type = "number";
      } else if (/^[+\-*/=<>~≈≡∝±∓]$/.test(tokText)) {
        type = "operator";
      }
      tokens.push({ type, text: tokText });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < part.length) {
      tokens.push({ type: "other", text: part.slice(lastIndex) });
    }

    const classified = tokens.map((t, idx) => {
      let role = "ambiguous";
      if (t.type === "latex" || t.type === "operator") {
        role = "math";
      } else if (t.type === "number") {
        role = "ambiguous";
      } else if (t.type === "word") {
        const len = t.text.length;
        if (len === 1) {
          if (ENGLISH_SINGLE_LETTERS.has(t.text)) {
            role = "text";
          } else {
            role = "math";
          }
        } else {
          if (MATH_WORDS.has(t.text.toLowerCase())) {
            role = "math";
          } else {
            const nextT = tokens[idx + 1];
            if (nextT && nextT.type === "latex" && (nextT.text.startsWith("^") || nextT.text.startsWith("_"))) {
              role = "math";
            } else {
              role = "text";
            }
          }
        }
      } else if (t.type === "other") {
        if (/[:;]/.test(t.text)) {
          role = "text";
        } else if (/^[0-9\s\(\)\[\]\{\}\.,?!'"\-–—]*$/.test(t.text)) {
          role = "ambiguous";
        } else {
          role = "text";
        }
      }
      return { ...t, role };
    });

    let resultPart = "";
    let idx = 0;
    while (idx < classified.length) {
      if (classified[idx].role === "text" || (classified[idx].role === "ambiguous" && !/[a-zA-Z0-9+\-*/=<>~≈≡∝±∓\^_\\]/.test(classified[idx].text))) {
        resultPart += classified[idx].text;
        idx++;
        continue;
      }
      let tempIdx = idx;
      let hasMathToken = false;
      let hasOperatorsOrVariables = false;
      while (tempIdx < classified.length) {
        if (classified[tempIdx].role === "text") break;
        if (classified[tempIdx].role === "math") {
          hasMathToken = true;
          hasOperatorsOrVariables = true;
        }
        if (classified[tempIdx].role === "ambiguous") {
          if (classified[tempIdx].type === "number" || /[0-9]/.test(classified[tempIdx].text)) {
            hasMathToken = true;
          }
        }
        tempIdx++;
      }
      const mathSequence = classified.slice(idx, tempIdx);
      let mathEnd = mathSequence.length;
      while (mathEnd > 0) {
        const lastTok = mathSequence[mathEnd - 1];
        if (lastTok.role === "ambiguous" && /^[\s\.,:;?!]*$/.test(lastTok.text)) {
          mathEnd--;
        } else {
          break;
        }
      }
      let mathStart = 0;
      while (mathStart < mathEnd) {
        const firstTok = mathSequence[mathStart];
        if (firstTok.role === "ambiguous" && /^[\s\.,:;?!]*$/.test(firstTok.text)) {
          mathStart++;
        } else {
          break;
        }
      }
      const validMathSequence = mathSequence.slice(mathStart, mathEnd);
      const rawMathStr = validMathSequence.map(t => t.text).join("");
      const cleanMathStr = rawMathStr.trim();
      const isRealMath = cleanMathStr.length > 0 && (
        hasOperatorsOrVariables || 
        cleanMathStr.includes("^") || 
        cleanMathStr.includes("_") || 
        cleanMathStr.includes("\\") ||
        /[0-9]+[a-zA-Z]/.test(cleanMathStr) ||
        /[a-zA-Z]\s*[+\-*/=<>~≈]\s*[0-9a-zA-Z]/.test(cleanMathStr) ||
        cleanMathStr.includes("=") || cleanMathStr.includes("<") || cleanMathStr.includes(">")
      );
      if (isRealMath) {
        for (let j = 0; j < mathStart; j++) resultPart += mathSequence[j].text;
        resultPart += "$" + cleanMathStr + "$";
        for (let j = mathEnd; j < mathSequence.length; j++) resultPart += mathSequence[j].text;
        idx = tempIdx;
      } else {
        resultPart += classified[idx].text;
        idx++;
      }
    }
    parts[i] = resultPart;
  }
  return parts.join("");
}

console.log("Output 1:", autoWrapMath("This is already $\\frac{2}{7}$ and we also have 5x^{2} + 11x - 12 = 0."));
console.log("Output 2:", autoWrapMath("I. 5x^{2} + 11x - 12 = 0"));
console.log("Output 3:", autoWrapMath("II. 3y^{2} - 19y + 28 = 0"));
