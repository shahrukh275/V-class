/**
 * Exact matrix and vector operations for the offline mathematics engine.
 *
 * The Python sidecar still owns calculus and limits. These are the finite, deterministic cases a
 * Class 9–12 classroom asks for most often: determinant, inverse, rank, dot and cross product,
 * magnitude, unit vector and the angle between two vectors. Every value is a `Frac`, so the board
 * never shows a rounded answer unless the answer itself is irrational.
 */

import { Frac, parseDecimal } from './fraction';
import type { MathOutcome, MathStep } from './solver';

const MAX_SIDE = 6;

function frac(token: string): Frac {
  const text = token.trim().replace(/−/g, '-');
  if (!text) throw new Error('empty number');
  if (text.includes('/')) {
    const [a, b] = text.split('/');
    return new Frac(Number(a), Number(b));
  }
  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const value = parseDecimal(body);
  return negative ? value.neg() : value;
}

function rows(src: string): string[] {
  return src
    .trim()
    .replace(/^[\[(]+|[)\]]+$/g, '')
    .split(/[;\n]+/)
    .map((row) => row.trim())
    .filter(Boolean);
}

function cells(row: string): string[] {
  return row
    .split(/[,\s]+/)
    .map((cell) => cell.trim())
    .filter(Boolean);
}

export function parseMatrix(src: string): Frac[][] {
  const matrix = rows(src).map((row) => cells(row).map(frac));
  if (matrix.length === 0 || matrix[0].length === 0) throw new Error('a matrix needs at least one number');
  if (matrix.length > MAX_SIDE || matrix[0].length > MAX_SIDE) {
    throw new Error(`matrices are limited to ${MAX_SIDE}×${MAX_SIDE}`);
  }
  if (matrix.some((row) => row.length !== matrix[0].length)) {
    throw new Error('every matrix row needs the same number of columns');
  }
  return matrix;
}

export function parseVectors(src: string): Frac[][] {
  return rows(src).map((row) => cells(row).map(frac));
}

function matrixLatex(matrix: Frac[][]): string {
  return `\\begin{pmatrix} ${matrix.map((row) => row.map((value) => value.toLatex()).join(' & ')).join(' \\\\ ')} \\end{pmatrix}`;
}

function vectorLatex(vector: Frac[]): string {
  return `\\left(${vector.map((value) => value.toLatex()).join(',\\; ')}\\right)`;
}

function square(matrix: Frac[][]): boolean {
  return matrix.length === matrix[0]?.length;
}

export function determinant(matrix: Frac[][]): Frac {
  if (!square(matrix)) throw new Error('a determinant needs a square matrix');
  const size = matrix.length;
  const work = matrix.map((row) => row.slice());
  let sign = Frac.ONE;
  for (let col = 0; col < size; col += 1) {
    let pivot = col;
    while (pivot < size && work[pivot][col].isZero()) pivot += 1;
    if (pivot === size) return Frac.ZERO;
    if (pivot !== col) {
      [work[pivot], work[col]] = [work[col], work[pivot]];
      sign = sign.neg();
    }
    for (let row = col + 1; row < size; row += 1) {
      const factor = work[row][col].div(work[col][col]);
      for (let k = col; k < size; k += 1) {
        work[row][k] = work[row][k].sub(factor.mul(work[col][k]));
      }
    }
  }
  return work.reduce((product, row, index) => product.mul(row[index]), sign);
}

/** Gauss-Jordan on [A | I]; the caller gets null when A is singular. */
export function inverse(matrix: Frac[][]): Frac[][] | null {
  if (!square(matrix)) throw new Error('an inverse needs a square matrix');
  const size = matrix.length;
  const work = matrix.map((row, index) => [
    ...row,
    ...Array.from({ length: size }, (_, column) => (column === index ? Frac.ONE : Frac.ZERO)),
  ]);
  for (let col = 0; col < size; col += 1) {
    let pivot = col;
    while (pivot < size && work[pivot][col].isZero()) pivot += 1;
    if (pivot === size) return null;
    if (pivot !== col) [work[pivot], work[col]] = [work[col], work[pivot]];
    const divisor = work[col][col];
    work[col] = work[col].map((value) => value.div(divisor));
    for (let row = 0; row < size; row += 1) {
      if (row === col || work[row][col].isZero()) continue;
      const factor = work[row][col];
      work[row] = work[row].map((value, k) => value.sub(factor.mul(work[col][k])));
    }
  }
  return work.map((row) => row.slice(size));
}

export function rank(matrix: Frac[][]): number {
  const work = matrix.map((row) => row.slice());
  const rowCount = work.length;
  const columnCount = work[0].length;
  let pivotRow = 0;
  for (let col = 0; col < columnCount && pivotRow < rowCount; col += 1) {
    let found = pivotRow;
    while (found < rowCount && work[found][col].isZero()) found += 1;
    if (found === rowCount) continue;
    [work[pivotRow], work[found]] = [work[found], work[pivotRow]];
    const divisor = work[pivotRow][col];
    work[pivotRow] = work[pivotRow].map((value) => value.div(divisor));
    for (let row = 0; row < rowCount; row += 1) {
      if (row === pivotRow || work[row][col].isZero()) continue;
      const factor = work[row][col];
      work[row] = work[row].map((value, k) => value.sub(factor.mul(work[pivotRow][k])));
    }
    pivotRow += 1;
  }
  return pivotRow;
}

function dot(a: Frac[], b: Frac[]): Frac {
  if (a.length !== b.length) throw new Error('the two vectors need the same number of components');
  return a.reduce((sum, value, index) => sum.add(value.mul(b[index])), Frac.ZERO);
}

function cross(a: Frac[], b: Frac[]): Frac[] {
  if (a.length !== 3 || b.length !== 3) throw new Error('a cross product needs two 3-component vectors');
  return [
    a[1].mul(b[2]).sub(a[2].mul(b[1])),
    a[2].mul(b[0]).sub(a[0].mul(b[2])),
    a[0].mul(b[1]).sub(a[1].mul(b[0])),
  ];
}

function magnitude(a: Frac[]): Frac {
  return dot(a, a);
}

function exactSqrtLatex(value: Frac): string {
  const root = value.exactSqrt();
  return root ? root.toLatex() : `\\sqrt{${value.toLatex()}}`;
}

function requirePair(src: string): [Frac[], Frac[]] {
  const vectors = parseVectors(src);
  if (vectors.length !== 2) throw new Error('give two vectors, separated by ";"');
  return [vectors[0], vectors[1]];
}

export function advancedMath(op: string, src: string): MathOutcome {
  const steps: MathStep[] = [];
  switch (op) {
    case 'det': {
      const matrix = parseMatrix(src);
      const value = determinant(matrix);
      steps.push({ latex: matrixLatex(matrix), note: 'the matrix' });
      return {
        op: 'det',
        title: 'Determinant',
        steps: [...steps, { latex: `\\det A = ${value.toLatex()}`, note: 'determinant' }],
        resultLatex: `\\det A = ${value.toLatex()}`,
      };
    }
    case 'inverse': {
      const matrix = parseMatrix(src);
      const result = inverse(matrix);
      if (!result) throw new Error('this matrix is singular; it has no inverse');
      steps.push({ latex: matrixLatex(matrix), note: 'the matrix' });
      return {
        op: 'inverse',
        title: 'Inverse matrix',
        steps: [...steps, { latex: `A^{-1} = ${matrixLatex(result)}`, note: 'Gauss-Jordan' }],
        resultLatex: `A^{-1} = ${matrixLatex(result)}`,
      };
    }
    case 'rank': {
      const matrix = parseMatrix(src);
      const value = rank(matrix);
      return {
        op: 'rank',
        title: 'Rank',
        steps: [{ latex: matrixLatex(matrix), note: 'the matrix' }, { latex: `\\operatorname{rank}(A) = ${value}`, note: 'number of pivots' }],
        resultLatex: `\\operatorname{rank}(A) = ${value}`,
      };
    }
    case 'dot': {
      const [a, b] = requirePair(src);
      const value = dot(a, b);
      return {
        op: 'dot',
        title: 'Dot product',
        steps: [
          { latex: `${vectorLatex(a)} \\cdot ${vectorLatex(b)}`, note: 'the vectors' },
          { latex: `= ${value.toLatex()}`, note: 'sum of products' },
        ],
        resultLatex: `\\vec a \\cdot \\vec b = ${value.toLatex()}`,
      };
    }
    case 'cross': {
      const [a, b] = requirePair(src);
      const value = cross(a, b);
      return {
        op: 'cross',
        title: 'Cross product',
        steps: [
          { latex: `${vectorLatex(a)} \\times ${vectorLatex(b)}`, note: 'the vectors' },
          { latex: `= ${vectorLatex(value)}`, note: 'determinant expansion' },
        ],
        resultLatex: `\\vec a \\times \\vec b = ${vectorLatex(value)}`,
      };
    }
    case 'magnitude': {
      const vectors = parseVectors(src);
      if (vectors.length !== 1) throw new Error('give one vector');
      const a = vectors[0];
      const squared = magnitude(a);
      const exact = exactSqrtLatex(squared);
      const decimal = Math.sqrt(squared.toNumber());
      const result = squared.exactSqrt() ? exact : `${exact} \\approx ${Math.round(decimal * 1e6) / 1e6}`;
      return {
        op: 'magnitude',
        title: 'Magnitude',
        steps: [
          { latex: `|${vectorLatex(a)}| = \\sqrt{${squared.toLatex()}}`, note: 'length from the dot product' },
          { latex: `= ${result}`, note: 'evaluate' },
        ],
        resultLatex: `|\\vec a| = ${result}`,
      };
    }
    case 'unit': {
      const vectors = parseVectors(src);
      if (vectors.length !== 1) throw new Error('give one vector');
      const a = vectors[0];
      const squared = magnitude(a);
      if (squared.isZero()) throw new Error('the zero vector has no direction');
      const length = Math.sqrt(squared.toNumber());
      const unit = a.map((value) => new Frac(Math.round((value.toNumber() / length) * 1e9), 1e9));
      return {
        op: 'unit',
        title: 'Unit vector',
        steps: [
          { latex: `\\hat a = \\frac{${vectorLatex(a)}}{${exactSqrtLatex(squared)}}`, note: 'divide by the length' },
          { latex: `\\approx ${vectorLatex(unit)}`, note: 'decimal components' },
        ],
        resultLatex: `\\hat a \\approx ${vectorLatex(unit)}`,
      };
    }
    case 'angle': {
      const [a, b] = requirePair(src);
      const lengths = magnitude(a).mul(magnitude(b));
      if (lengths.isZero()) throw new Error('the angle needs two non-zero vectors');
      const cosine = dot(a, b).toNumber() / Math.sqrt(lengths.toNumber());
      if (cosine < -1 - 1e-9 || cosine > 1 + 1e-9) throw new Error('the vectors did not give a valid angle');
      const degrees = (Math.acos(Math.max(-1, Math.min(1, cosine))) * 180) / Math.PI;
      const rounded = Math.round(degrees * 1e6) / 1e6;
      return {
        op: 'angle',
        title: 'Angle between vectors',
        steps: [
          { latex: `\\cos\\theta = \\frac{\\vec a \\cdot \\vec b}{|\\vec a||\\vec b|}`, note: 'formula' },
          { latex: `\\theta \\approx ${rounded}^\\circ`, note: 'inverse cosine' },
        ],
        resultLatex: `\\theta \\approx ${rounded}^\\circ`,
      };
    }
    default:
      throw new Error(`"${op}" is not an offline matrix or vector operation`);
  }
}

/** The matrix/vector operations the local engine owns. */
export const ADVANCED_OPS = new Set(['det', 'inverse', 'rank', 'dot', 'cross', 'magnitude', 'unit', 'angle']);
