/**
 * Exact polynomial calculus for the offline engine. The SymPy sidecar still owns limits, series,
 * products, chains and trigonometry; these two operations cover the polynomial questions a school
 * asks most often without needing Python on the device.
 */

import { Frac } from './fraction';
import { parseExpressionWithVar } from './parser';
import { polyFrom, polyToLatex, type Poly } from './poly';
import type { MathOutcome } from './solver';
import { differentiate, integrate, latex, parse } from './symbolic';

export function derivativePolynomial(poly: Poly): Poly {
  if (poly.length <= 1) return [Frac.ZERO];
  return polyFrom(poly.slice(1).map((coefficient, index) => coefficient.mul(new Frac(index + 1))));
}

export function integralPolynomial(poly: Poly): Poly {
  return polyFrom([Frac.ZERO, ...poly.map((coefficient, index) => coefficient.div(new Frac(index + 1)))]);
}

/**
 * The derivative the class sees. A polynomial takes the exact short path; anything else (a product, a
 * chain, trigonometry, an exponential, a logarithm) goes through the symbolic engine, which refuses what
 * it cannot do exactly rather than printing an approximation.
 */
export function derivative(src: string): MathOutcome {
  const polynomial = polynomialOrNull(src);
  if (!polynomial) return symbolicDerivative(src);
  const { poly, v } = polynomial;
  const answer = derivativePolynomial(poly);
  const expression = polyToLatex(poly, v);
  const result = polyToLatex(answer, v);
  return {
    op: 'derivative',
    title: 'Derivative',
    steps: [
      { latex: `\\frac{d}{d${v}}\\left(${expression}\\right)`, note: 'expression' },
      { latex: `= ${result}`, note: 'power rule' },
    ],
    resultLatex: `\\frac{d}{d${v}}\\left(${expression}\\right) = ${result}`,
  };
}

export function integral(src: string): MathOutcome {
  const polynomial = polynomialOrNull(src);
  if (!polynomial) return symbolicIntegral(src);
  const { poly, v } = polynomial;
  const answer = integralPolynomial(poly);
  const expression = polyToLatex(poly, v);
  const result = polyToLatex(answer, v);
  return {
    op: 'integral',
    title: 'Integral',
    steps: [
      { latex: `\\int ${expression}\\,d${v}`, note: 'expression' },
      { latex: `= ${result} + C`, note: 'power rule' },
    ],
    resultLatex: `\\int ${expression}\\,d${v} = ${result} + C`,
  };
}

function polynomialOrNull(src: string): { poly: Poly; v: string } | null {
  try {
    return parseExpressionWithVar(src);
  } catch {
    return null;
  }
}

function symbolicDerivative(src: string): MathOutcome {
  const { expr, v } = parse(src);
  const answer = differentiate(expr, v);
  const expression = latex(expr);
  const result = latex(answer);
  return {
    op: 'derivative',
    title: 'Derivative',
    steps: [
      { latex: `\\frac{d}{d${v}}\\left(${expression}\\right)`, note: 'expression' },
      { latex: `= ${result}`, note: 'differentiated term by term' },
    ],
    resultLatex: `\\frac{d}{d${v}}\\left(${expression}\\right) = ${result}`,
  };
}

function symbolicIntegral(src: string): MathOutcome {
  const { expr, v } = parse(src);
  const answer = integrate(expr, v);
  const expression = latex(expr);
  const result = latex(answer);
  return {
    op: 'integral',
    title: 'Integral',
    steps: [
      { latex: `\\int ${expression}\\,d${v}`, note: 'expression' },
      { latex: `= ${result} + C`, note: 'integrated term by term' },
    ],
    resultLatex: `\\int ${expression}\\,d${v} = ${result} + C`,
  };
}
