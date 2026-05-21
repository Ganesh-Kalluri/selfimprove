/**
 * physics-formulas.ts — Physics Formula Pattern Matcher
 * Provides pattern-based recognition of common physics and engineering formulas
 * encountered in Testbook exam questions (SSC, Banking, RRB, GATE, etc.).
 * Acts as a pre-processing step: if a raw string matches a known formula template,
 * returns a pre-built LaTeX string, bypassing the general-purpose Pratt parser.
 */

export interface PhysicsFormulaMatch {
  latex: string;
  domain: string;
  name: string;
  confidence: number;
}

interface FormulaPattern {
  pattern: RegExp;
  template: (m: RegExpMatchArray) => string;
  domain: string;
  name: string;
  confidence: number;
}

const FORMULAS: FormulaPattern[] = [
  // ─── Mechanics ───────────────────────────────────────────────

  // F = ma
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "mechanics",
    name: "F=ma",
    confidence: 0.85,
  },
  // v = u + at
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\+\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} + ${m[3]} ${m[4]}`,
    domain: "mechanics",
    name: "v=u+at",
    confidence: 0.85,
  },
  // s = ut + ½at² (with unicode ½ and ²)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\+\s*[½]\s*([A-Za-z])\s*([A-Za-z])\s*[²]\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]} + \\frac{1}{2} ${m[4]} ${m[5]}^{2}`,
    domain: "mechanics",
    name: "s=ut+½at²",
    confidence: 0.95,
  },
  // s = ut + 1/2 at^2 (ascii form)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\+\s*1\s*\/\s*2\s*([A-Za-z])\s*([A-Za-z])\s*\^\s*2\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]} + \\frac{1}{2} ${m[4]} ${m[5]}^{2}`,
    domain: "mechanics",
    name: "s=ut+½at²",
    confidence: 0.95,
  },
  // s = ut + (1/2)at² (parenthesized fraction)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\+\s*\(\s*1\s*\/\s*2\s*\)\s*([A-Za-z])\s*([A-Za-z])\s*\^\s*2\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]} + \\frac{1}{2} ${m[4]} ${m[5]}^{2}`,
    domain: "mechanics",
    name: "s=ut+½at²",
    confidence: 0.95,
  },
  // v² = u² + 2as (unicode superscript)
  {
    pattern: /^\s*([A-Za-z])\s*[²]\s*=\s*([A-Za-z])\s*[²]\s*\+\s*2\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]}^{2} = ${m[2]}^{2} + 2 ${m[3]} ${m[4]}`,
    domain: "mechanics",
    name: "v²=u²+2as",
    confidence: 0.95,
  },
  // v^2 = u^2 + 2as (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*\^\s*2\s*=\s*([A-Za-z])\s*\^\s*2\s*\+\s*2\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]}^{2} = ${m[2]}^{2} + 2 ${m[3]} ${m[4]}`,
    domain: "mechanics",
    name: "v²=u²+2as",
    confidence: 0.95,
  },
  // p = mv (momentum)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "mechanics",
    name: "p=mv",
    confidence: 0.85,
  },
  // KE = ½mv² (unicode)
  {
    pattern: /^\s*KE\s*=\s*[½]\s*([A-Za-z])\s*([A-Za-z])\s*[²]\s*$/,
    template: (m) => `KE = \\frac{1}{2} ${m[1]} ${m[2]}^{2}`,
    domain: "mechanics",
    name: "KE=½mv²",
    confidence: 0.95,
  },
  // KE = 1/2 mv^2 (ascii)
  {
    pattern: /^\s*KE\s*=\s*1\s*\/\s*2\s*([A-Za-z])\s*([A-Za-z])\s*\^\s*2\s*$/,
    template: (m) => `KE = \\frac{1}{2} ${m[1]} ${m[2]}^{2}`,
    domain: "mechanics",
    name: "KE=½mv²",
    confidence: 0.95,
  },
  // KE = (1/2)mv^2 (parenthesized)
  {
    pattern: /^\s*KE\s*=\s*\(\s*1\s*\/\s*2\s*\)\s*([A-Za-z])\s*([A-Za-z])\s*\^\s*2\s*$/,
    template: (m) => `KE = \\frac{1}{2} ${m[1]} ${m[2]}^{2}`,
    domain: "mechanics",
    name: "KE=½mv²",
    confidence: 0.95,
  },
  // PE = mgh
  {
    pattern: /^\s*PE\s*=\s*([A-Za-z])\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `PE = ${m[1]} ${m[2]} ${m[3]}`,
    domain: "mechanics",
    name: "PE=mgh",
    confidence: 0.90,
  },
  // W = Fd (work)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "mechanics",
    name: "W=Fd",
    confidence: 0.85,
  },
  // P = W/t (power)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{${m[2]}}{${m[3]}}`,
    domain: "mechanics",
    name: "P=W/t",
    confidence: 0.85,
  },

  // ─── Electricity ─────────────────────────────────────────────

  // V = IR (Ohm's law)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "electricity",
    name: "V=IR",
    confidence: 0.85,
  },
  // P = VI
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "electricity",
    name: "P=VI",
    confidence: 0.85,
  },
  // P = I²R (unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*[²]\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]}^{2} ${m[3]}`,
    domain: "electricity",
    name: "P=I²R",
    confidence: 0.90,
  },
  // P = I^2 R (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\^\s*2\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]}^{2} ${m[3]}`,
    domain: "electricity",
    name: "P=I²R",
    confidence: 0.90,
  },
  // P = V²/R (unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*[²]\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{${m[2]}^{2}}{${m[3]}}`,
    domain: "electricity",
    name: "P=V²/R",
    confidence: 0.90,
  },
  // P = V^2/R (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\^\s*2\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{${m[2]}^{2}}{${m[3]}}`,
    domain: "electricity",
    name: "P=V²/R",
    confidence: 0.90,
  },
  // Q = CV (charge)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "electricity",
    name: "Q=CV",
    confidence: 0.85,
  },
  // C = εA/d (capacitance — with epsilon variants)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*[εϵ]\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{\\varepsilon ${m[2]}}{${m[3]}}`,
    domain: "electricity",
    name: "C=εA/d",
    confidence: 0.90,
  },
  // C = eA/d (ascii epsilon)
  {
    pattern: /^\s*C\s*=\s*epsilon\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/i,
    template: (m) => `C = \\frac{\\varepsilon ${m[1]}}{${m[2]}}`,
    domain: "electricity",
    name: "C=εA/d",
    confidence: 0.90,
  },
  // τ = RC (time constant — with tau)
  {
    pattern: /^\s*[τ]\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `\\tau = ${m[1]} ${m[2]}`,
    domain: "electricity",
    name: "τ=RC",
    confidence: 0.90,
  },
  // tau = RC (ascii)
  {
    pattern: /^\s*tau\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/i,
    template: (m) => `\\tau = ${m[1]} ${m[2]}`,
    domain: "electricity",
    name: "τ=RC",
    confidence: 0.85,
  },

  // ─── Optics ──────────────────────────────────────────────────

  // 1/f = 1/v - 1/u (mirror/lens equation)
  {
    pattern: /^\s*1\s*\/\s*([A-Za-z])\s*=\s*1\s*\/\s*([A-Za-z])\s*-\s*1\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `\\frac{1}{${m[1]}} = \\frac{1}{${m[2]}} - \\frac{1}{${m[3]}}`,
    domain: "optics",
    name: "1/f=1/v-1/u",
    confidence: 0.95,
  },
  // 1/f = 1/v + 1/u (lens equation variant)
  {
    pattern: /^\s*1\s*\/\s*([A-Za-z])\s*=\s*1\s*\/\s*([A-Za-z])\s*\+\s*1\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `\\frac{1}{${m[1]}} = \\frac{1}{${m[2]}} + \\frac{1}{${m[3]}}`,
    domain: "optics",
    name: "1/f=1/v+1/u",
    confidence: 0.95,
  },
  // m = v/u (magnification)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{${m[2]}}{${m[3]}}`,
    domain: "optics",
    name: "m=v/u",
    confidence: 0.85,
  },
  // n = sini/sinr (Snell's law)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*sin\s*([A-Za-z])\s*\/\s*sin\s*([A-Za-z])\s*$/i,
    template: (m) => `${m[1]} = \\frac{\\sin ${m[2]}}{\\sin ${m[3]}}`,
    domain: "optics",
    name: "n=sini/sinr",
    confidence: 0.95,
  },
  // n = sin(i)/sin(r) (parenthesized)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*sin\s*\(\s*([A-Za-z])\s*\)\s*\/\s*sin\s*\(\s*([A-Za-z])\s*\)\s*$/i,
    template: (m) => `${m[1]} = \\frac{\\sin ${m[2]}}{\\sin ${m[3]}}`,
    domain: "optics",
    name: "n=sini/sinr",
    confidence: 0.95,
  },
  // 1/f = (n-1)(1/R1 - 1/R2) (lensmaker's equation)
  {
    pattern: /^\s*1\s*\/\s*([A-Za-z])\s*=\s*\(\s*([A-Za-z])\s*-\s*1\s*\)\s*\(\s*1\s*\/\s*([A-Za-z0-9]+)\s*-\s*1\s*\/\s*([A-Za-z0-9]+)\s*\)\s*$/,
    template: (m) => `\\frac{1}{${m[1]}} = (${m[2]} - 1)\\left(\\frac{1}{${m[3]}} - \\frac{1}{${m[4]}}\\right)`,
    domain: "optics",
    name: "Lensmaker",
    confidence: 0.95,
  },

  // ─── Thermodynamics ──────────────────────────────────────────

  // Q = mcΔT (with Δ)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*[ΔΔ]\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]} \\Delta ${m[4]}`,
    domain: "thermodynamics",
    name: "Q=mcΔT",
    confidence: 0.95,
  },
  // Q = mc delta T (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*delta\s*([A-Za-z])\s*$/i,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]} \\Delta ${m[4]}`,
    domain: "thermodynamics",
    name: "Q=mcΔT",
    confidence: 0.90,
  },
  // PV = nRT (ideal gas law)
  {
    pattern: /^\s*([A-Za-z])\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} ${m[2]} = ${m[3]} ${m[4]} ${m[5]}`,
    domain: "thermodynamics",
    name: "PV=nRT",
    confidence: 0.85,
  },
  // η = 1 - T2/T1 (Carnot efficiency — with eta)
  {
    pattern: /^\s*[ηn]\s*=\s*1\s*-\s*([A-Za-z])([0-9])\s*\/\s*([A-Za-z])([0-9])\s*$/,
    template: (m) => `\\eta = 1 - \\frac{${m[1]}_{${m[2]}}}{${m[3]}_{${m[4]}}}`,
    domain: "thermodynamics",
    name: "η=1-T₂/T₁",
    confidence: 0.95,
  },
  // eta = 1 - T2/T1 (ascii)
  {
    pattern: /^\s*eta\s*=\s*1\s*-\s*([A-Za-z])([0-9])\s*\/\s*([A-Za-z])([0-9])\s*$/i,
    template: (m) => `\\eta = 1 - \\frac{${m[1]}_{${m[2]}}}{${m[3]}_{${m[4]}}}`,
    domain: "thermodynamics",
    name: "η=1-T₂/T₁",
    confidence: 0.90,
  },
  // ΔS = Q/T (entropy)
  {
    pattern: /^\s*[ΔΔ]\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `\\Delta ${m[1]} = \\frac{${m[2]}}{${m[3]}}`,
    domain: "thermodynamics",
    name: "ΔS=Q/T",
    confidence: 0.90,
  },
  // delta S = Q/T (ascii)
  {
    pattern: /^\s*delta\s*([A-Za-z])\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/i,
    template: (m) => `\\Delta ${m[1]} = \\frac{${m[2]}}{${m[3]}}`,
    domain: "thermodynamics",
    name: "ΔS=Q/T",
    confidence: 0.85,
  },

  // ─── Waves ───────────────────────────────────────────────────

  // v = fλ (wave speed — with lambda)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*[λ]\s*$/,
    template: (m) => `${m[1]} = ${m[2]} \\lambda`,
    domain: "waves",
    name: "v=fλ",
    confidence: 0.90,
  },
  // v = f lambda (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*lambda\s*$/i,
    template: (m) => `${m[1]} = ${m[2]} \\lambda`,
    domain: "waves",
    name: "v=fλ",
    confidence: 0.85,
  },
  // f = 1/T (frequency)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*1\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{1}{${m[2]}}`,
    domain: "waves",
    name: "f=1/T",
    confidence: 0.90,
  },
  // y = Asin(ωt + φ) (wave equation — with unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*sin\s*\(\s*[ωw]\s*([A-Za-z])\s*\+\s*[φϕ]\s*\)\s*$/i,
    template: (m) => `${m[1]} = ${m[2]} \\sin(\\omega ${m[3]} + \\varphi)`,
    domain: "waves",
    name: "y=Asin(ωt+φ)",
    confidence: 0.95,
  },
  // y = Asin(wt + phi) (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*sin\s*\(\s*([A-Za-z])\s*([A-Za-z])\s*\+\s*([A-Za-z])\s*\)\s*$/i,
    template: (m) => `${m[1]} = ${m[2]} \\sin(${m[3]} ${m[4]} + ${m[5]})`,
    domain: "waves",
    name: "y=Asin(ωt+φ)",
    confidence: 0.80,
  },

  // ─── Modern Physics ──────────────────────────────────────────

  // E = mc² (unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*[²]\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}^{2}`,
    domain: "modern-physics",
    name: "E=mc²",
    confidence: 0.90,
  },
  // E = mc^2 (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\^\s*2\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}^{2}`,
    domain: "modern-physics",
    name: "E=mc²",
    confidence: 0.90,
  },
  // E = hf (photon energy)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = ${m[2]} ${m[3]}`,
    domain: "modern-physics",
    name: "E=hf",
    confidence: 0.85,
  },
  // λ = h/p (de Broglie wavelength — unicode)
  {
    pattern: /^\s*[λ]\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/,
    template: (m) => `\\lambda = \\frac{${m[1]}}{${m[2]}}`,
    domain: "modern-physics",
    name: "λ=h/p",
    confidence: 0.90,
  },
  // lambda = h/p (ascii)
  {
    pattern: /^\s*lambda\s*=\s*([A-Za-z])\s*\/\s*([A-Za-z])\s*$/i,
    template: (m) => `\\lambda = \\frac{${m[1]}}{${m[2]}}`,
    domain: "modern-physics",
    name: "λ=h/p",
    confidence: 0.85,
  },
  // E = hc/λ (photon energy with wavelength — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\/\s*[λ]\s*$/,
    template: (m) => `${m[1]} = \\frac{${m[2]} ${m[3]}}{\\lambda}`,
    domain: "modern-physics",
    name: "E=hc/λ",
    confidence: 0.90,
  },
  // E = hc/lambda (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*([A-Za-z])\s*([A-Za-z])\s*\/\s*lambda\s*$/i,
    template: (m) => `${m[1]} = \\frac{${m[2]} ${m[3]}}{\\lambda}`,
    domain: "modern-physics",
    name: "E=hc/λ",
    confidence: 0.85,
  },

  // ─── Geometry ────────────────────────────────────────────────

  // A = πr² (circle area — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*[π]\s*([A-Za-z])\s*[²]\s*$/,
    template: (m) => `${m[1]} = \\pi ${m[2]}^{2}`,
    domain: "geometry",
    name: "A=πr²",
    confidence: 0.95,
  },
  // A = pi r^2 (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*pi\s*([A-Za-z])\s*\^\s*2\s*$/i,
    template: (m) => `${m[1]} = \\pi ${m[2]}^{2}`,
    domain: "geometry",
    name: "A=πr²",
    confidence: 0.90,
  },
  // C = 2πr (circumference — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*2\s*[π]\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = 2 \\pi ${m[2]}`,
    domain: "geometry",
    name: "C=2πr",
    confidence: 0.95,
  },
  // C = 2 pi r (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*2\s*pi\s*([A-Za-z])\s*$/i,
    template: (m) => `${m[1]} = 2 \\pi ${m[2]}`,
    domain: "geometry",
    name: "C=2πr",
    confidence: 0.90,
  },
  // V = (4/3)πr³ (sphere volume — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*\(\s*4\s*\/\s*3\s*\)\s*[π]\s*([A-Za-z])\s*[³]\s*$/,
    template: (m) => `${m[1]} = \\frac{4}{3} \\pi ${m[2]}^{3}`,
    domain: "geometry",
    name: "V=(4/3)πr³",
    confidence: 0.95,
  },
  // V = (4/3) pi r^3 (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*\(\s*4\s*\/\s*3\s*\)\s*pi\s*([A-Za-z])\s*\^\s*3\s*$/i,
    template: (m) => `${m[1]} = \\frac{4}{3} \\pi ${m[2]}^{3}`,
    domain: "geometry",
    name: "V=(4/3)πr³",
    confidence: 0.90,
  },
  // V = 4/3 πr³ (no parens — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*4\s*\/\s*3\s*[π]\s*([A-Za-z])\s*[³]\s*$/,
    template: (m) => `${m[1]} = \\frac{4}{3} \\pi ${m[2]}^{3}`,
    domain: "geometry",
    name: "V=(4/3)πr³",
    confidence: 0.90,
  },
  // A = ½bh (triangle area — unicode)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*[½]\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{1}{2} ${m[2]} ${m[3]}`,
    domain: "geometry",
    name: "A=½bh",
    confidence: 0.90,
  },
  // A = 1/2 bh (ascii)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*1\s*\/\s*2\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{1}{2} ${m[2]} ${m[3]}`,
    domain: "geometry",
    name: "A=½bh",
    confidence: 0.90,
  },
  // A = (1/2)bh (parenthesized)
  {
    pattern: /^\s*([A-Za-z])\s*=\s*\(\s*1\s*\/\s*2\s*\)\s*([A-Za-z])\s*([A-Za-z])\s*$/,
    template: (m) => `${m[1]} = \\frac{1}{2} ${m[2]} ${m[3]}`,
    domain: "geometry",
    name: "A=½bh",
    confidence: 0.90,
  },
];

export function matchPhysicsFormula(input: string): PhysicsFormulaMatch | null {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > 200) {
    return null;
  }

  let bestMatch: PhysicsFormulaMatch | null = null;

  for (const formula of FORMULAS) {
    const m = trimmed.match(formula.pattern);
    if (m && formula.confidence >= 0.8) {
      const candidate: PhysicsFormulaMatch = {
        latex: formula.template(m),
        domain: formula.domain,
        name: formula.name,
        confidence: formula.confidence,
      };
      if (!bestMatch || candidate.confidence > bestMatch.confidence) {
        bestMatch = candidate;
      }
    }
  }

  return bestMatch;
}
