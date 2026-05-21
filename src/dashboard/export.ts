/**
 * export.ts — Multi-format Export Manager
 * Exports saved questions as DOCX, Anki Flashcards, Markdown, PDF, CSV, and JSON.
 */

import { Question } from "../common/types";
import { logger } from "../common/logger";
import { toLocalDateKey } from "../common/dates";
import { sanitizeHtml, stripHtmlToText } from "../common/sanitize";
import { exportMctdb } from "./db-io";

function tagName(t: string | null): string {
  return { C: "Concept", S: "Speed", A: "Attention", G: "Guess" }[t || ""] || "";
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function stripHtml(html: string): string {
  return stripHtmlToText(html);
}

// ─── Markdown Export ─────────────────────────────────────────────────────────
function exportMarkdown(questions: Question[]): void {
  const today = toLocalDateKey();
  let md = `# 📊 MCTracker Study Guide — ${today}\n\n`;
  md += `**Total Questions:** ${questions.length}  \n\n---\n\n`;

  questions.forEach((q, idx) => {
    md += `## Q${idx + 1}. ${q.section || "General"} — ${q.topic || "Uncategorized"}\n\n`;
    md += `| Field | Value |\n|---|---|\n`;
    md += `| **Status** | ${q.status || "—"} |\n`;
    md += `| **Error Tag** | ${q.errorTag ? `[${q.errorTag}] ${tagName(q.errorTag)}` : "—"} |\n`;
    md += `| **Speed** | ${q.speedClassification || "—"} |\n`;
    md += `| **Your Time** | ${q.rawUserTime || "—"} |\n`;
    md += `| **Avg Time** | ${q.rawAvgTime || "—"} |\n`;
    md += `| **Date** | ${formatDate(q.savedAt)} |\n\n`;
    md += `### Question\n\n${stripHtml(q.questionText || "—")}\n\n`;
    md += `**Your Answer:** ${stripHtml(q.userAnswer || "—")}  \n`;
    md += `**Correct Answer:** ${stripHtml(q.correctAnswer || "—")}  \n`;
    if (q.note) md += `**Note:** ${q.note}  \n`;
    md += `\n_Revision Strategy:_ ___________________\n\n---\n\n`;
  });

  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  downloadBlob(blob, `MCT_Study_Guide_${today}.md`);
  logger.info("EXPORT", `Exported ${questions.length} questions as Markdown`);
}

// ─── CSV Export ──────────────────────────────────────────────────────────────
function exportCSV(questions: Question[]): void {
  const headers = [
    "ID",
    "Date",
    "Section",
    "Topic",
    "Status",
    "ErrorTag",
    "Speed",
    "UserTime",
    "AvgTime",
    "Difficulty",
    "Question",
    "YourAnswer",
    "CorrectAnswer",
    "Note",
  ];
  const csvRows = [headers.join(",")];

  for (const q of questions) {
    const row = [
      q.id,
      q.date,
      `"${(q.section || "").replace(/"/g, '""')}"`,
      `"${(q.topic || "").replace(/"/g, '""')}"`,
      q.status,
      q.errorTag || "",
      `"${(q.speedClassification || "").replace(/"/g, '""')}"`,
      q.rawUserTime || "",
      q.rawAvgTime || "",
      q.difficulty || "",
      `"${stripHtml(q.questionText || "")
        .replace(/"/g, '""')
        .substring(0, 200)}"`,
      `"${stripHtml(q.userAnswer || "").replace(/"/g, '""')}"`,
      `"${stripHtml(q.correctAnswer || "").replace(/"/g, '""')}"`,
      `"${(q.note || "").replace(/"/g, '""')}"`,
    ];
    csvRows.push(row.join(","));
  }

  const blob = new Blob([csvRows.join("\n")], { type: "text/csv;charset=utf-8" });
  const today = toLocalDateKey();
  downloadBlob(blob, `MCT_Questions_${today}.csv`);
  logger.info("EXPORT", `Exported ${questions.length} questions as CSV`);
}

// ─── JSON Export ─────────────────────────────────────────────────────────────
function exportJSON(questions: Question[]): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    totalQuestions: questions.length,
    questions,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const today = toLocalDateKey();
  downloadBlob(blob, `MCT_Questions_${today}.json`);
  logger.info("EXPORT", `Exported ${questions.length} questions as JSON`);
}

// ─── Anki Flashcard Export ────────────────────────────────────────────────────
function exportAnki(questions: Question[]): void {
  const rows: string[] = [];

  for (const q of questions) {
    const front = [
      `[${q.section || "—"}] ${q.topic || "—"}`,
      "",
      stripHtml(q.questionText || "—"),
    ].join("\n");

    const back = [
      `Status: ${q.status}`,
      `Error Tag: ${q.errorTag ? `[${q.errorTag}] ${tagName(q.errorTag)}` : "None"}`,
      `Speed: ${q.speedClassification || "—"}`,
      ``,
      `Your Answer: ${stripHtml(q.userAnswer || "—")}`,
      `Correct Answer: ${stripHtml(q.correctAnswer || "—")}`,
      q.note ? `Note: ${q.note}` : "",
    ]
      .filter((l) => l !== undefined)
      .join("\n");

    // Anki format: front tab back, with HTML-encoded newlines
    const frontAnki = front.replace(/\n/g, "<br>");
    const backAnki = back.replace(/\n/g, "<br>");
    rows.push(`${frontAnki}\t${backAnki}`);
  }

  const blob = new Blob([rows.join("\n")], { type: "text/plain;charset=utf-8" });
  const today = toLocalDateKey();
  downloadBlob(blob, `MCT_Anki_${today}.txt`);
  logger.info("EXPORT", `Exported ${questions.length} questions as Anki flashcards`);
}

// ─── PDF Export (Print-Ready HTML) ───────────────────────────────────────────
function exportPDF(questions: Question[]): void {
  const today = toLocalDateKey();

  const body = questions
    .map(
      (q, i) => `
    <div class="question-block">
      <h3>Q${i + 1}. ${sanitizeHtml(q.section || "General")} — ${sanitizeHtml(q.topic || "Uncategorized")}</h3>
      <table class="meta-table">
        <tr><td><b>Status</b></td><td>${sanitizeHtml(q.status)}</td><td><b>Error Tag</b></td><td>${q.errorTag ? `[${sanitizeHtml(q.errorTag)}] ${tagName(q.errorTag)}` : "—"}</td></tr>
        <tr><td><b>Speed</b></td><td>${sanitizeHtml(q.speedClassification || "—")}</td><td><b>Date</b></td><td>${formatDate(q.savedAt)}</td></tr>
        <tr><td><b>Your Time</b></td><td>${sanitizeHtml(q.rawUserTime || "—")}</td><td><b>Avg Time</b></td><td>${sanitizeHtml(q.rawAvgTime || "—")}</td></tr>
      </table>
      <p><b>Question:</b></p>
      <div class="question-text">${sanitizeHtml(q.questionText || "—")}</div>
      <p><b>Your Answer:</b> ${stripHtml(q.userAnswer || "—")}</p>
      <p><b>Correct Answer:</b> ${stripHtml(q.correctAnswer || "—")}</p>
      ${q.note ? `<p><b>Note:</b> ${sanitizeHtml(q.note)}</p>` : ""}
      <p class="revision-line">Revision Strategy: _____________________________________</p>
      <hr/>
    </div>
  `
    )
    .join("");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8"/>
  <title>MCTracker Study Guide — ${today}</title>
  <style>
    body { font-family: 'Calibri', sans-serif; font-size: 12pt; color: #333; margin: 20px; }
    h1 { color: #2c3e50; border-bottom: 2px solid #2c3e50; }
    h2 { color: #34495e; margin-top: 20px; }
    h3 { color: #2980b9; margin-top: 16px; margin-bottom: 6px; font-size: 13pt; }
    .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 11pt; }
    .meta-table td { padding: 4px 8px; border: 1px solid #ccc; }
    .question-text { background: #f8f8f8; border-left: 3px solid #2980b9; padding: 8px 12px; margin: 6px 0; }
    .revision-line { color: #888; font-style: italic; }
    hr { border: none; border-top: 1px solid #ddd; margin: 14px 0; }
    .question-block { page-break-inside: avoid; margin-bottom: 20px; }
    table.mct-table { width: 100%; border-collapse: collapse; margin: 10px 0; }
    table.mct-table th, table.mct-table td { border: 1px solid #ccc; padding: 6px 10px; }
    table.mct-table th { background: #e9ecef; font-weight: bold; }
    @page { margin: 20mm; }
  </style>
</head>
<body>
  <h1>📊 MCTracker Study Guide</h1>
  <h2>${today} — ${questions.length} Questions</h2>
  ${body}
</body>
</html>`;

  // Open in new window for printing
  const win = window.open("", "_blank");
  if (!win) {
    logger.warn("EXPORT", "Could not open print window. Please allow popups for this extension.");
    return;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 800);
  logger.info("EXPORT", `Opened ${questions.length} questions for PDF printing`);
}

// Helper to dynamically load docx.min.js in the extension context
async function loadDocxScript(): Promise<any> {
  if ((window as any).docx) return (window as any).docx;

  return new Promise((resolve, reject) => {
    logger.info("EXPORT", "Attempting to dynamically load docx.min.js");
    const script = document.createElement("script");
    script.src = typeof chrome !== "undefined" && chrome.runtime?.getURL 
      ? chrome.runtime.getURL("libs/docx.min.js") 
      : "/libs/docx.min.js";
    
    script.onload = () => {
      if ((window as any).docx) {
        logger.info("EXPORT", "docx.min.js loaded dynamically successfully");
        resolve((window as any).docx);
      } else {
        reject(new Error("docx.min.js loaded but window.docx is still undefined"));
      }
    };
    
    script.onerror = (err) => {
      reject(new Error("Failed to load docx.min.js script dynamically"));
    };
    
    document.head.appendChild(script);
  });
}

// ─── DOCX Export (via docx.js library) ───────────────────────────────────────
async function exportDocx(questions: Question[]): Promise<void> {
  const win = window as any;
  let docxLib = win.docx;

  if (!docxLib) {
    try {
      docxLib = await loadDocxScript();
    } catch (err) {
      logger.warn("EXPORT", "Failed to load docx.min.js dynamically", err);
    }
  }

  if (!docxLib) {
    logger.warn("EXPORT", "docx.min.js not loaded — window.docx is undefined. Cannot generate DOCX.");
    alert("DOCX export library failed to load. Exporting as plain text instead.\n\nPlease reload the extension and try again.");
    exportPlainText(questions);
    return;
  }

  const {
    Document,
    Paragraph,
    TextRun,
    HeadingLevel,
    Packer,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    ShadingType,
    Math: OfficeMath,
    MathRun,
    MathFraction,
    MathSuperScript,
    MathSubScript,
    MathRadical,
    MathRoundBrackets,
    MathSquareBrackets,
    MathCurlyBrackets,
    ImageRun,
  } = docxLib;

  const RIGHT_SENTINEL = { __right: true };

  function latexToMathChildren(latexStr: string): any[] {
    let pos = 0;
    const s = latexStr.trim();

    function peek(): string | null {
      return pos < s.length ? s[pos] : null;
    }
    function advance(): string {
      return s[pos++];
    }
    function skipSpaces(): void {
      while (pos < s.length && s[pos] === " ") pos++;
    }

    function parseGroup(): any[] {
      skipSpaces();
      if (peek() === "{") {
        advance();
        const items = parseSequence("}");
        if (peek() === "}") advance();
        return items.length ? items : [new MathRun(" ")];
      }
      const tok = parseSingleToken();
      if (!tok) return [new MathRun(" ")];
      if (tok === RIGHT_SENTINEL) return [new MathRun(" ")];
      return Array.isArray(tok) ? tok : [tok];
    }

    function parseOptional(): string | null {
      skipSpaces();
      if (peek() !== "[") return null;
      advance();
      let content = "";
      let depth = 1;
      while (pos < s.length && depth > 0) {
        if (s[pos] === "[") depth++;
        else if (s[pos] === "]") {
          depth--;
          if (depth === 0) {
            pos++;
            break;
          }
        }
        content += s[pos++];
      }
      return content.trim();
    }

    function parseSingleToken(): any {
      skipSpaces();
      if (pos >= s.length || peek() === "}") return null;

      if (peek() === "{") {
        const g = parseGroup();
        return g.length === 1 ? g[0] : g;
      }

      if (peek() === "\\") {
        advance();
        if (pos < s.length && !/[a-zA-Z]/.test(s[pos])) {
          const ch = advance();
          if (ch === "," || ch === ";" || ch === "!" || ch === ":") return new MathRun(" ");
          if (ch === "\\") return new MathRun(" ");
          return new MathRun(ch);
        }
        let cmd = "";
        while (pos < s.length && /[a-zA-Z]/.test(s[pos])) cmd += s[pos++];

        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          return new MathFraction({ numerator: parseGroup(), denominator: parseGroup() });
        }
        if (cmd === "sqrt") {
          const opt = parseOptional();
          const c = parseGroup();
          return opt
            ? new MathRadical({ children: c, degree: [new MathRun(opt)] })
            : new MathRadical({ children: c });
        }
        if (cmd === "left") {
          skipSpaces();
          let openBracket = "(";
          if (peek() === "\\") {
            advance();
            let bc = "";
            while (pos < s.length && /[a-zA-Z]/.test(s[pos])) bc += s[pos++];
            openBracket = bc;
          } else if (pos < s.length) {
            openBracket = advance();
          }
          const inner = parseSequence(null);
          if (openBracket === "(" || openBracket === ")")
            return new MathRoundBrackets({ children: inner });
          if (openBracket === "[" || openBracket === "]")
            return new MathSquareBrackets({ children: inner });
          if (["{", "}", "lbrace", "rbrace"].includes(openBracket))
            return new MathCurlyBrackets({ children: inner });
          return inner.length === 1 ? inner[0] : inner;
        }
        if (cmd === "right") {
          skipSpaces();
          if (peek() === "\\") {
            advance();
            while (pos < s.length && /[a-zA-Z]/.test(s[pos])) pos++;
          } else if (pos < s.length) advance();
          return RIGHT_SENTINEL;
        }
        if (cmd === "mathbb") {
          skipSpaces();
          if (peek() === "{") {
            advance();
            let content = "";
            let depth = 1;
            while (pos < s.length && depth > 0) {
              if (s[pos] === "{") depth++;
              else if (s[pos] === "}") {
                depth--;
                if (depth === 0) {
                  pos++;
                  break;
                }
              }
              content += s[pos++];
            }
            const bbMap: { [key: string]: string } = {
              A: "𝔸",
              B: "𝔹",
              C: "ℂ",
              D: "𝔻",
              E: "𝔼",
              F: "𝔽",
              G: "𝔾",
              H: "ℍ",
              I: "𝕀",
              J: "𝕁",
              K: "𝕂",
              L: "𝕃",
              M: "𝕄",
              N: "ℕ",
              O: "𝕆",
              P: "ℙ",
              Q: "ℚ",
              R: "ℝ",
              S: "𝕊",
              T: "𝕋",
              U: "𝕌",
              V: "𝕍",
              W: "𝕎",
              X: "𝕏",
              Y: "𝕐",
              Z: "ℤ",
              a: "𝕒",
              b: "𝕓",
              c: "𝕔",
              d: "𝕕",
              e: "𝕖",
              f: "𝕗",
              g: "𝕘",
              h: "𝕙",
              i: "𝕚",
              j: "𝕛",
              k: "𝕜",
              l: "𝕝",
              m: "𝕞",
              n: "𝕟",
              o: "𝕠",
              p: "𝕡",
              q: "𝕢",
              r: "𝕣",
              s: "𝕤",
              t: "𝕥",
              u: "𝕦",
              v: "𝕧",
              w: "𝕨",
              x: "𝕩",
              y: "𝕪",
              z: "𝕫",
            };
            const val = bbMap[content] || content;
            return new MathRun(val);
          }
        }

        const opMap: { [key: string]: string } = {
          // Operators / Relations
          times: "\u00D7",
          div: "\u00F7",
          pm: "\u00B1",
          mp: "\u2213",
          cdot: "\u00B7",
          leq: "\u2264",
          le: "\u2264",
          geq: "\u2265",
          ge: "\u2265",
          neq: "\u2260",
          ne: "\u2260",
          approx: "\u2248",
          equiv: "\u2261",
          infty: "\u221E",
          partial: "\u2202",
          nabla: "\u2207",
          propto: "\u221D",
          therefore: "\u2234",
          because: "\u2235",
          angle: "\u2220",
          triangle: "\u25B3",
          perp: "\u22A5",
          parallel: "\u2225",
          nparallel: "\u2226",
          sim: "\u223C",
          simeq: "\u2243",
          cong: "\u2245",
          ll: "\u226A",
          gg: "\u226B",
          coloneqq: "\u2254",
          eqqcolon: "\u2255",
          ast: "*",
          setminus: "\u2216",

          // Arrows & Harpoons
          rightarrow: "\u2192",
          leftarrow: "\u2190",
          leftrightarrow: "\u2194",
          Rightarrow: "\u21D2",
          Leftarrow: "\u21D0",
          Leftrightarrow: "\u21D4",
          uparrow: "\u2191",
          downarrow: "\u2193",
          updownarrow: "\u2195",
          Uparrow: "\u21D1",
          Downarrow: "\u21D3",
          Updownarrow: "\u21D5",
          rightharpoonup: "\u21C0",
          leftharpoonup: "\u21BC",
          rightleftharpoons: "\u21CB",
          leftleft: "\u21C7",
          rightright: "\u21C9",
          upuparrows: "\u21C8",
          downdownarrows: "\u21CA",
          nLeftarrow: "\u21CD",
          nLeftrightarrow: "\u21CE",
          nRightarrow: "\u21CF",
          nrightarrow: "\u219B",
          nleftarrow: "\u219A",

          // Logic & Calculus closed loops
          land: "\u2227",
          lor: "\u2228",
          neg: "\u00AC",
          oiint: "\u222F",
          oiiint: "\u2230",

          // Geometry / Bullet / Prime / Constants / Others
          prime: "\u2032",
          backprime: "\u2035",
          measuredangle: "\u2221",
          sphericalangle: "\u2222",
          triangledown: "\u25BD",
          bullet: "\u2022",
          circ: "\u2218",
          square: "\u25A1",
          boxplus: "\u229E",
          boxminus: "\u229F",
          boxtimes: "\u22A0",
          boxdot: "\u22A1",
          circledcirc: "\u229A",
          circledast: "\u229B",
          circleddash: "\u229D",

          // Lowercase Greek
          alpha: "\u03B1",
          beta: "\u03B2",
          gamma: "\u03B3",
          delta: "\u03B4",
          epsilon: "\u03B5",
          zeta: "\u03B6",
          eta: "\u03B7",
          theta: "\u03B8",
          iota: "\u03B9",
          kappa: "\u03BA",
          lambda: "\u03BB",
          mu: "\u03BC",
          nu: "\u03BD",
          xi: "\u03BE",
          pi: "\u03C0",
          rho: "\u03C1",
          sigma: "\u03C3",
          tau: "\u03C4",
          upsilon: "\u03C5",
          phi: "\u03C6",
          chi: "\u03C7",
          psi: "\u03C8",
          omega: "\u03C9",
          vartheta: "\u03D1",
          varpi: "\u03D6",
          varrho: "\u03F1",
          varsigma: "\u03C2",
          varphi: "\u03D5",

          // Uppercase Greek
          Gamma: "\u0393",
          Delta: "\u0394",
          Theta: "\u0398",
          Lambda: "\u039B",
          Xi: "\u039E",
          Pi: "\u03A0",
          Sigma: "\u03A3",
          Upsilon: "\u03A5",
          Phi: "\u03A6",
          Psi: "\u03A8",
          Omega: "\u03A9",

          // Constants
          hbar: "\u210F",
          ell: "\u2113",
          wp: "\u2118",
          Re: "\u211C",
          Im: "\u2111",
          aleph: "\u2135",
          mho: "\u2127",
          AA: "\u00C5",

          // Sum, Product, Integrals
          sum: "\u2211",
          prod: "\u220F",
          int: "\u222B",
          iint: "\u222C",
          iiint: "\u222D",
          oint: "\u222E",
          bigcup: "\u22C3",
          bigcap: "\u22C2",
          sqrt: "\u221A",

          // Set operators & Quantifiers
          in: "\u2208",
          notin: "\u2209",
          cap: "\u2229",
          cup: "\u222A",
          subset: "\u2282",
          supset: "\u2283",
          subseteq: "\u2286",
          supseteq: "\u2287",
          nsubset: "\u2284",
          nsubseteq: "\u2288",
          nsupseteq: "\u2289",
          emptyset: "\u2205",
          forall: "\u2200",
          exists: "\u2203",
          nexists: "\u2204",
          oplus: "\u2295",
          ominus: "\u2296",
          otimes: "\u2297",
          odot: "\u2299",
          sqcap: "\u2293",
          sqcup: "\u2294",
          uplus: "\u228E",
          sqsubset: "\u228F",
          sqsupset: "\u2290",
          sqsubseteq: "\u2291",
          sqsupseteq: "\u2292",
          vdash: "\u22A2",
          dashv: "\u22A3",
          top: "\u22A4",
          typeof: "\u22A8", // \vDash
          Vdash: "\u22A9",
          nvdash: "\u22AC",
          nvDash: "\u22AD",
          nVdash: "\u22AE",
          triangleleft: "\u25C1",
          triangleright: "\u25B7",
          trianglelefteq: "\u22B4",
          trianglerighteq: "\u22B5",
          bigwedge: "\u22C0",
          linejoin: "\u22C1", // \bigvee
          bigvee: "\u22C1",
          diamond: "\u22C4",
          star: "\u22C6",
          bowtie: "\u22C8",
          ltimes: "\u22C9",
          rtimes: "\u22CA",
          lll: "\u22D8",
          ggg: "\u22D9",
          ntriangleleft: "\u22EA",
          ntriangleright: "\u22EB",
          ntrianglelefteq: "\u22EC",
          ntrianglerighteq: "\u22ED",
          vdots: "\u22EE",
          cdots: "\u22EF",
          ddots: "\u22F1"
        };
        if (opMap[cmd]) return new MathRun(opMap[cmd]);

        if (["text", "mathrm", "mathbf", "mathcal", "mathit"].includes(cmd)) {
          skipSpaces();
          if (peek() === "{") {
            advance();
            let content = "";
            let depth = 1;
            while (pos < s.length && depth > 0) {
              if (s[pos] === "{") depth++;
              else if (s[pos] === "}") {
                depth--;
                if (depth === 0) {
                  pos++;
                  break;
                }
              }
              content += s[pos++];
            }
            return new MathRun(content);
          }
        }

        return new MathRun(cmd);
      }

      if (peek() === "&") {
        advance();
        return new MathRun("   ");
      }
      return new MathRun(advance());
    }

    function parseSequence(endChar: string | null): any[] {
      const result: any[] = [];
      while (pos < s.length && peek() !== endChar) {
        skipSpaces();
        if (pos >= s.length || peek() === endChar) break;
        let token = parseSingleToken();
        if (!token) continue;
        if (token === RIGHT_SENTINEL) break;
        if (Array.isArray(token)) {
          result.push(...token);
          continue;
        }

        skipSpaces();
        if (peek() === "^") {
          advance();
          const sup = parseGroup();
          result.push(new MathSuperScript({ children: [token], superScript: sup }));
        } else if (peek() === "_") {
          advance();
          const sub = parseGroup();
          result.push(new MathSubScript({ children: [token], subScript: sub }));
        } else {
          result.push(token);
        }
      }
      return result;
    }

    try {
      const children = parseSequence(null);
      return children.length ? children : [new MathRun(latexStr)];
    } catch (_) {
      return [new MathRun(latexStr)];
    }
  }

  function textToMixedRuns(text: string, opts: any = {}): any[] {
    if (!text) return [];
    const parts: any[] = [];
    const re = /\$\$(.*?)\$\$|\$([^$]+)\$|\\\[(.*?)\\\]|\\\((.*?)\\\)/gs;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) {
        const before = text.slice(last, m.index);
        if (before) parts.push(new TextRun({ text: before, ...opts }));
      }
      const latex = m[1] || m[2] || m[3] || m[4];
      try {
        const mc = latexToMathChildren(latex);
        if (mc.length) parts.push(new OfficeMath({ children: mc }));
      } catch (_) {
        parts.push(new TextRun({ text: m[0], ...opts }));
      }
      last = re.lastIndex;
    }
    if (last < text.length) {
      const rest = text.slice(last);
      if (rest) parts.push(new TextRun({ text: rest, ...opts }));
    }
    return parts.length ? parts : text ? [new TextRun({ text, ...opts })] : [];
  }

  async function fetchDocxImage(url: string, widthStr: string, heightStr: string) {
    try {
      let width = parseInt(widthStr, 10) || 400;
      let height = parseInt(heightStr, 10) || 300;
      if (width > 600) {
        height = Math.round(height * (600 / width));
        width = 600;
      }
      let arrayBuffer: ArrayBuffer;
      if (url.startsWith("data:")) {
        const b64 = url.split(",")[1];
        if (!b64) return null;
        const binaryString = atob(b64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) bytes[i] = binaryString.charCodeAt(i);
        arrayBuffer = bytes.buffer;
      } else {
        const res = await fetch(url);
        if (!res.ok) return null;
        arrayBuffer = await res.arrayBuffer();
      }
      return new ImageRun({ data: arrayBuffer, transformation: { width, height } });
    } catch (_err) {
      logger.warn("EXPORT", `Failed to fetch image for DOCX: ${url}`);
      return null;
    }
  }

  async function htmlToDocxParagraphs(htmlString: string): Promise<any[]> {
    if (!htmlString) return [new Paragraph({ text: "—" })];
    const safeHtmlString = sanitizeHtml(htmlString);
    if (!/<[^>]+>/.test(safeHtmlString)) {
      return [new Paragraph({ children: textToMixedRuns(safeHtmlString), spacing: { after: 80 } })];
    }

    const dp = new DOMParser();
    const doc2 = dp.parseFromString("<body>" + safeHtmlString + "</body>", "text/html");
    const body2 = doc2.body;
    const result: any[] = [];

    function nodeToRuns(node: ChildNode, opts: any = {}): any[] {
      const runs: any[] = [];
      for (const child of node.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          const txt = child.textContent || "";
          if (txt) runs.push(...textToMixedRuns(txt, opts));
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const t = (child as Element).tagName.toLowerCase();
          if (t === "b" || t === "strong") runs.push(...nodeToRuns(child, { ...opts, bold: true }));
          else if (t === "i" || t === "em")
            runs.push(...nodeToRuns(child, { ...opts, italics: true }));
          else if (t === "u") runs.push(...nodeToRuns(child, { ...opts, underline: {} }));
          else if (t === "br") runs.push(new TextRun({ text: "", break: 1 }));
          else runs.push(...nodeToRuns(child, opts));
        }
      }
      return runs;
    }

    function processTable(tableEl: Element): any {
      const rows = Array.from(tableEl.querySelectorAll("tr"));
      const wordRows = rows.map((row) => {
        const cells = Array.from(row.querySelectorAll("th, td"));
        const wordCells = cells.map((cell) => {
          const isTh = cell.tagName.toLowerCase() === "th";
          const cellRuns = nodeToRuns(cell, isTh ? { bold: true } : {});
          return new TableCell({
            children: [
              new Paragraph({
                children: cellRuns.length ? cellRuns : [new TextRun({ text: " " })],
                spacing: { after: 60 },
              }),
            ],
            shading: isTh ? { type: ShadingType.SOLID, color: "2D3748" } : undefined,
          });
        });
        return new TableRow({ children: wordCells });
      });
      return new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: wordRows,
        borders: {
          top: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
          left: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
          right: { style: BorderStyle.SINGLE, size: 4, color: "CCCCCC" },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "EAEAEA" },
          insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "EAEAEA" },
        },
      });
    }

    let pendingRuns: any[] = [];
    function flushRuns(): void {
      if (pendingRuns.length) {
        result.push(new Paragraph({ children: pendingRuns, spacing: { after: 80 } }));
        pendingRuns = [];
      }
    }

    async function processNode(node: ChildNode): Promise<void> {
      if (node.nodeType === Node.TEXT_NODE) {
        const txt = node.textContent || "";
        if (txt.trim()) pendingRuns.push(...textToMixedRuns(txt));
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const t = (node as Element).tagName.toLowerCase();
        if (t === "table") {
          flushRuns();
          result.push(processTable(node as Element));
          result.push(new Paragraph({ spacing: { after: 80 } }));
        } else if (t === "img") {
          flushRuns();
          const imgEl = node as HTMLImageElement;
          const src = imgEl.getAttribute("src");
          if (src) {
            const imageRun = await fetchDocxImage(
              src,
              imgEl.getAttribute("width") || "",
              imgEl.getAttribute("height") || ""
            );
            if (imageRun)
              result.push(new Paragraph({ children: [imageRun], spacing: { after: 80 } }));
          }
        } else if (t === "ul" || t === "ol") {
          flushRuns();
          const listItems = Array.from(node.childNodes).filter(
            (c) => c.nodeType === Node.ELEMENT_NODE && (c as Element).tagName.toLowerCase() === "li"
          ) as Element[];

          let index = 1;
          for (const li of listItems) {
            const prefix = t === "ul" ? "• " : `${index}. `;
            const prefixRun = new TextRun({ text: prefix, bold: true });
            const liRuns = nodeToRuns(li);

            result.push(
              new Paragraph({
                children: [prefixRun, ...liRuns],
                indent: { left: 720 },
                spacing: { after: 60 },
              })
            );
            index++;
          }
        } else if (t === "br") {
          pendingRuns.push(new TextRun({ text: "", break: 1 }));
        } else if (t === "p" || t === "div") {
          flushRuns();
          for (const child of Array.from(node.childNodes)) await processNode(child);
          flushRuns();
        } else if (t === "b" || t === "strong") {
          pendingRuns.push(...nodeToRuns(node, { bold: true }));
        } else if (t === "i" || t === "em") {
          pendingRuns.push(...nodeToRuns(node, { italics: true }));
        } else if (t === "u") {
          pendingRuns.push(...nodeToRuns(node, { underline: {} }));
        } else {
          for (const child of Array.from(node.childNodes)) await processNode(child);
        }
      }
    }

    for (const child of Array.from(body2.childNodes)) await processNode(child);
    flushRuns();
    return result.length ? result : [new Paragraph({ text: "—" })];
  }

  const para = (text: string, opts: any = {}) =>
    new Paragraph({ children: [new TextRun({ text, ...opts })], spacing: { after: 120 } });

  const heading = (text: string, level: any = HeadingLevel.HEADING_1) =>
    new Paragraph({ text, heading: level, spacing: { after: 200, before: 300 } });

  const boldPara = (label: string, value: string) =>
    new Paragraph({
      children: [
        new TextRun({ text: `${label}: `, bold: true }),
        new TextRun({ text: value || "—" }),
      ],
      spacing: { after: 80 },
    });

  const boldParaWithMath = (label: string, value: string) =>
    new Paragraph({
      children: [
        new TextRun({ text: `${label}: `, bold: true }),
        ...textToMixedRuns(value || "—"),
      ],
      spacing: { after: 80 },
    });

  const divider = () =>
    new Paragraph({ text: "─".repeat(60), spacing: { after: 160, before: 160 } });

  const buildQuestionBlock = async (q: Question, idx: number): Promise<any[]> => [
    heading(
      `Q${idx + 1}. ${q.section || "General"} — ${q.topic || "Uncategorized"}`,
      HeadingLevel.HEADING_3
    ),
    boldPara("Status", q.status),
    boldPara("Error Tag", q.errorTag ? `[${q.errorTag}] ${tagName(q.errorTag)}` : "Not tagged"),
    boldPara("Speed", q.speedClassification || "—"),
    boldPara("Your Time", q.rawUserTime ? `${q.rawUserTime} (${q.userTimeSecs}s)` : "—"),
    boldPara("Avg Time", q.rawAvgTime ? `${q.rawAvgTime} (${q.avgTimeSecs}s)` : "—"),
    boldPara("Date", formatDate(q.savedAt)),
    new Paragraph({ spacing: { after: 80 } }),
    new Paragraph({
      children: [new TextRun({ text: "Question:", bold: true, underline: {} })],
      spacing: { after: 60 },
    }),
    ...(await htmlToDocxParagraphs(q.questionText || "—")),
    boldParaWithMath("Your Answer", q.userAnswer || "—"),
    boldParaWithMath("Correct Answer", q.correctAnswer || "—"),
    ...(q.note
      ? [
          new Paragraph({
            children: [new TextRun({ text: "Note: ", bold: true })],
            spacing: { before: 80, after: 60 },
          }),
          ...(await htmlToDocxParagraphs(q.note)),
        ]
      : []),
    new Paragraph({ spacing: { after: 80 } }),
    para("Revision Strategy: ___________________________________________________________", {
      italics: true,
      color: "999999",
    }),
    divider(),
  ];

  const today = toLocalDateKey();
  const headerSection = [
    heading("📊 Weekly Meta-Cognitive Audit", HeadingLevel.HEADING_1),
    para("Complete this reflection honestly before reviewing your mistakes:", {
      italics: true,
      color: "666666",
    }),
    new Paragraph({ spacing: { after: 60, before: 160 } }),
    new Paragraph({
      children: [new TextRun({ text: "1. Which section improved most this week?", bold: true })],
      spacing: { after: 40 },
    }),
    para("Answer: _________________________________________________________________________", {
      color: "888888",
    }),
    para("", {}),
    new Paragraph({
      children: [new TextRun({ text: "2. Which error type was most frequent?", bold: true })],
      spacing: { after: 40 },
    }),
    para("Answer: _________________________________________________________________________", {
      color: "888888",
    }),
    para("", {}),
    new Paragraph({
      children: [
        new TextRun({ text: "3. What ONE concrete change will you make next week?", bold: true }),
      ],
      spacing: { after: 40 },
    }),
    para("Answer: _________________________________________________________________________", {
      color: "888888",
    }),
    para("", {}),
    divider(),
    heading(`📝 Questions Export  (${today})`, HeadingLevel.HEADING_2),
    para(`Total questions: ${questions.length}`, { color: "888888" }),
    new Paragraph({ spacing: { after: 200 } }),
  ];

  const questionBlocks: any[] = [];
  for (let idx = 0; idx < questions.length; idx++) {
    const block = await buildQuestionBlock(questions[idx], idx);
    questionBlocks.push(...block);
  }
  const doc = new Document({
    styles: { default: { document: { run: { font: "Calibri", size: 24 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } },
        children: [...headerSection, ...questionBlocks],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `MCT_Study_Guide_${today}.docx`);
  logger.info("EXPORT", `Exported ${questions.length} questions as DOCX`);
}

// ─── Plain Text Fallback ──────────────────────────────────────────────────────
function exportPlainText(questions: Question[]): void {
  const today = toLocalDateKey();
  let text = `WEEKLY META-COGNITIVE AUDIT\n${"=".repeat(60)}\n\n`;
  text += `Questions Export — ${today}\nTotal: ${questions.length}\n\n`;

  questions.forEach((q, i) => {
    text += `Q${i + 1}. [${q.section || "—"}] ${q.topic || "—"}\n`;
    text += `Status: ${q.status}  |  Tag: ${q.errorTag || "—"}  |  Speed: ${q.speedClassification || "—"}\n`;
    text += `Time: ${q.rawUserTime || "—"} (Avg: ${q.rawAvgTime || "—"})\n\n`;
    text += `Question:\n${stripHtml(q.questionText || "—")}\n`;
    text += `Your Answer: ${stripHtml(q.userAnswer || "—")}\n`;
    text += `Correct Answer: ${stripHtml(q.correctAnswer || "—")}\n`;
    if (q.note) text += `Note: ${q.note}\n`;
    text += `\n${"─".repeat(60)}\n\n`;
  });

  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  downloadBlob(blob, `MCT_Study_Guide_${today}.txt`);
}

// ─── Public Export Dispatcher ─────────────────────────────────────────────────
export async function runExport(questions: Question[], format: string): Promise<void> {
  if (questions.length === 0) {
    alert("No questions found for the selected scope.");
    return;
  }

  switch (format) {
    case "mctdb":
      await exportMctdb(questions);
      break;
    case "docx":
      await exportDocx(questions);
      break;
    case "markdown":
      exportMarkdown(questions);
      break;
    case "csv":
      exportCSV(questions);
      break;
    case "json":
      exportJSON(questions);
      break;
    case "anki":
      exportAnki(questions);
      break;
    case "pdf":
      exportPDF(questions);
      break;
    default:
      logger.warn("EXPORT", `Unknown export format: ${format}`);
      alert(`Unknown export format: ${format}`);
  }
}
