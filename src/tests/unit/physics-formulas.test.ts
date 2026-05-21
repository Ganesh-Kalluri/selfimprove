/**
 * physics-formulas.test.ts — Unit tests for the physics formula pattern matcher
 */

import { describe, it, expect } from "vitest";
import { matchPhysicsFormula, PhysicsFormulaMatch } from "../../content/parser/physics-formulas";

function expectMatch(input: string, expectedName: string, expectedDomain: string): PhysicsFormulaMatch {
  const result = matchPhysicsFormula(input);
  expect(result).not.toBeNull();
  expect(result!.name).toBe(expectedName);
  expect(result!.domain).toBe(expectedDomain);
  expect(result!.latex).toBeTruthy();
  expect(result!.confidence).toBeGreaterThanOrEqual(0.8);
  return result!;
}

describe("Physics Formula Matcher — Mechanics", () => {
  it("matches s=ut+½at² (unicode)", () => {
    expectMatch("s = u t + ½ a t ²", "s=ut+½at²", "mechanics");
  });

  it("matches s=ut+1/2 at^2 (ascii)", () => {
    expectMatch("s = u t + 1 / 2 a t ^ 2", "s=ut+½at²", "mechanics");
  });

  it("matches v²=u²+2as (unicode)", () => {
    expectMatch("v ² = u ² + 2 a s", "v²=u²+2as", "mechanics");
  });

  it("matches v^2=u^2+2as (ascii)", () => {
    expectMatch("v ^ 2 = u ^ 2 + 2 a s", "v²=u²+2as", "mechanics");
  });

  it("matches KE=½mv² (unicode)", () => {
    expectMatch("KE = ½ m v ²", "KE=½mv²", "mechanics");
  });

  it("matches PE=mgh", () => {
    expectMatch("PE = m g h", "PE=mgh", "mechanics");
  });
});

describe("Physics Formula Matcher — Electricity", () => {
  it("matches P=I²R (unicode)", () => {
    expectMatch("P = I ² R", "P=I²R", "electricity");
  });

  it("matches P=V²/R (unicode)", () => {
    expectMatch("P = V ² / R", "P=V²/R", "electricity");
  });

  it("matches C=εA/d (epsilon)", () => {
    expectMatch("C = ε A / d", "C=εA/d", "electricity");
  });

  it("matches τ=RC (tau)", () => {
    expectMatch("τ = R C", "τ=RC", "electricity");
  });
});

describe("Physics Formula Matcher — Optics", () => {
  it("matches 1/f=1/v-1/u (mirror equation)", () => {
    const result = expectMatch("1 / f = 1 / v - 1 / u", "1/f=1/v-1/u", "optics");
    expect(result.latex).toContain("\\frac{1}");
  });

  it("matches n=sini/sinr (Snell's law)", () => {
    const result = expectMatch("n = sin i / sin r", "n=sini/sinr", "optics");
    expect(result.latex).toContain("\\sin");
  });

  it("matches n=sin(i)/sin(r) (parenthesized)", () => {
    const result = expectMatch("n = sin ( i ) / sin ( r )", "n=sini/sinr", "optics");
    expect(result.latex).toContain("\\frac");
  });
});

describe("Physics Formula Matcher — Thermodynamics", () => {
  it("matches Q=mcΔT (unicode delta)", () => {
    const result = expectMatch("Q = m c Δ T", "Q=mcΔT", "thermodynamics");
    expect(result.latex).toContain("\\Delta");
  });

  it("matches η=1-T2/T1 (Carnot efficiency)", () => {
    const result = expectMatch("η = 1 - T2 / T1", "η=1-T₂/T₁", "thermodynamics");
    expect(result.latex).toContain("\\eta");
    expect(result.latex).toContain("\\frac");
  });
});

describe("Physics Formula Matcher — Waves & Modern Physics", () => {
  it("matches v=fλ (wave speed)", () => {
    const result = expectMatch("v = f λ", "v=fλ", "waves");
    expect(result.latex).toContain("\\lambda");
  });

  it("matches f=1/T (frequency)", () => {
    const result = expectMatch("f = 1 / T", "f=1/T", "waves");
    expect(result.latex).toContain("\\frac{1}");
  });

  it("matches λ=h/p (de Broglie)", () => {
    const result = expectMatch("λ = h / p", "λ=h/p", "modern-physics");
    expect(result.latex).toContain("\\lambda");
    expect(result.latex).toContain("\\frac");
  });
});

describe("Physics Formula Matcher — Geometry", () => {
  it("matches A=πr² (circle area)", () => {
    const result = expectMatch("A = π r ²", "A=πr²", "geometry");
    expect(result.latex).toContain("\\pi");
    expect(result.latex).toContain("^{2}");
  });

  it("matches C=2πr (circumference)", () => {
    const result = expectMatch("C = 2 π r", "C=2πr", "geometry");
    expect(result.latex).toContain("2 \\pi");
  });

  it("matches V=(4/3)πr³ (sphere volume)", () => {
    const result = expectMatch("V = ( 4 / 3 ) π r ³", "V=(4/3)πr³", "geometry");
    expect(result.latex).toContain("\\frac{4}{3}");
    expect(result.latex).toContain("\\pi");
  });

  it("matches A=½bh (triangle area)", () => {
    const result = expectMatch("A = ½ b h", "A=½bh", "geometry");
    expect(result.latex).toContain("\\frac{1}{2}");
  });
});

describe("Physics Formula Matcher — Edge Cases", () => {
  it("returns null for empty input", () => {
    expect(matchPhysicsFormula("")).toBeNull();
  });

  it("returns null for very long strings", () => {
    expect(matchPhysicsFormula("x".repeat(201))).toBeNull();
  });

  it("returns null for non-formula text", () => {
    expect(matchPhysicsFormula("The quick brown fox")).toBeNull();
  });

  it("returns null for complex expressions that aren't simple formulas", () => {
    expect(matchPhysicsFormula("x^{2} + 3x + 2 = (x+1)(x+2)")).toBeNull();
  });
});
