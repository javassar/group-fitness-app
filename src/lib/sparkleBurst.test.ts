import { describe, expect, it, vi } from 'vitest';
import {
  createSparkleParticles,
  drawSparkleParticle,
  evaluateSparkleEnvelope,
  fireSparkleBurst,
  SPARKLE_DURATION_MS,
  SPARKLE_SIZES_PX,
} from './sparkleBurst';

describe('sparkleBurst', () => {
  it('creates varied 12-19px particles with alternating flat CW/CCW 2D spins', () => {
    const particles = createSparkleParticles(400, 800, ['#D96B88', '#EE95AE'], 100);
    expect(particles).toHaveLength(48);

    const sizesUsed = new Set(particles.map((p) => p.size));
    for (const expectedSize of SPARKLE_SIZES_PX) {
      expect(sizesUsed.has(expectedSize)).toBe(true);
    }

    const cwSpins = particles.filter((p) => p.spinDeg >= 320 && p.spinDeg <= 410);
    const ccwSpins = particles.filter((p) => p.spinDeg <= -310 && p.spinDeg >= -390);
    expect(cwSpins.length).toBe(24);
    expect(ccwSpins.length).toBe(24);
    expect(particles.every((p) => p.durationMs === SPARKLE_DURATION_MS)).toBe(true);
  });

  it('spawns sparkles from custom checkmark origin with full-area launch speeds', () => {
    const particles = createSparkleParticles(
      400,
      800,
      ['#D96B88'],
      0,
      Math.random,
      { x: 145, y: 310 },
    );
    expect(particles.every((p) => p.x === 145 && p.y === 310)).toBe(true);

    const maxSpeed = Math.max(...particles.map((p) => Math.hypot(p.vx, p.vy)));
    expect(maxSpeed).toBeGreaterThan(28);
  });

  it('pops above 1.0x near the apex then shrinks and fades to 0', () => {
    const start = evaluateSparkleEnvelope(0);
    expect(start.scale).toBeCloseTo(0.2, 5);
    expect(start.opacity).toBeCloseTo(0, 5);

    const apex = evaluateSparkleEnvelope(0.22);
    expect(apex.scale).toBeGreaterThan(1.05);
    expect(apex.scale).toBeLessThanOrEqual(1.2);
    expect(apex.opacity).toBeCloseTo(1, 5);

    const end = evaluateSparkleEnvelope(1);
    expect(end.scale).toBeGreaterThanOrEqual(0.4);
    expect(end.scale).toBeLessThanOrEqual(0.5);
    expect(end.opacity).toBeCloseTo(0, 5);
  });

  it('draws the 24x24 star with uniform X/Y scale (no 3D tilt squashing) and #FFF8F2 center dot', () => {
    const scaleCalls: Array<[number, number]> = [];
    const fillStyles: string[] = [];
    const alphas: number[] = [];
    const arcs: Array<[number, number, number]> = [];
    let currentAlpha = 1;
    let currentFillStyle = '';

    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: (x: number, y: number) => scaleCalls.push([x, y]),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc: (x: number, y: number, r: number) => arcs.push([x, y, r]),
      fill: () => {
        alphas.push(currentAlpha);
        fillStyles.push(currentFillStyle);
      },
      set globalAlpha(value: number) {
        currentAlpha = value;
      },
      get globalAlpha() {
        return currentAlpha;
      },
      set fillStyle(value: string) {
        currentFillStyle = value;
      },
      get fillStyle() {
        return currentFillStyle;
      },
    } as unknown as CanvasRenderingContext2D;

    const particle = createSparkleParticles(400, 800, ['#D4B483'], 0, () => 0.5)[0];
    drawSparkleParticle(fakeCtx, particle, 0.22);

    expect(scaleCalls).toHaveLength(1);
    expect(scaleCalls[0][0]).toBeCloseTo(scaleCalls[0][1], 6);
    expect(fillStyles).toEqual(['#D4B483', '#FFF8F2']);
    expect(alphas[0]).toBeCloseTo(1, 5);
    expect(alphas[1]).toBeCloseTo(0.8, 5);
    expect(arcs).toEqual([[0, 0, 1.5]]);
  });

  it('draws snowflake particles as 6-arm crystals with no #FFF8F2 gleam dot', () => {
    const strokes: string[] = [];
    const fill = vi.fn();
    const arc = vi.fn();
    const rotate = vi.fn();
    let currentStrokeStyle = '';

    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate,
      scale: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc,
      fill,
      stroke: () => strokes.push(currentStrokeStyle),
      set globalAlpha(_value: number) {},
      set strokeStyle(value: string) {
        currentStrokeStyle = value;
      },
      get strokeStyle() {
        return currentStrokeStyle;
      },
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    } as unknown as CanvasRenderingContext2D;

    const particles = createSparkleParticles(
      400,
      800,
      ['#4C72B8', '#6B93D6'],
      0,
      () => 0.25,
      { x: 145, y: 310 },
      'snowflake',
    );
    expect(particles.every((p) => p.shape === 'snowflake')).toBe(true);

    drawSparkleParticle(fakeCtx, particles[0], 0.22);
    expect(strokes).toHaveLength(6);
    expect(strokes.every((s) => s === '#4C72B8')).toBe(true);
    expect(fill).not.toHaveBeenCalled();
    expect(arc).not.toHaveBeenCalled();
  });

  it('creates alternating maple and oak leaves that rotate flat in 2D without glow or gleam dots', () => {
    const scaleCalls: Array<[number, number]> = [];
    const fills: string[] = [];
    const arc = vi.fn();
    let currentFillStyle = '';

    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: (x: number, y: number) => scaleCalls.push([x, y]),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc,
      fill: () => fills.push(currentFillStyle),
      set globalAlpha(_value: number) {},
      set fillStyle(value: string) {
        currentFillStyle = value;
      },
      get fillStyle() {
        return currentFillStyle;
      },
    } as unknown as CanvasRenderingContext2D;

    const particles = createSparkleParticles(
      400,
      800,
      ['#C85A28', '#D49A3A'],
      0,
      () => 0.25,
      { x: 145, y: 310 },
      'leaves',
    );
    expect(particles.some((p) => p.shape === 'mapleLeaf')).toBe(true);
    expect(particles.some((p) => p.shape === 'oakLeaf')).toBe(true);
    expect(particles.every((p) => p.size >= 17 && p.size <= 24)).toBe(true);

    drawSparkleParticle(fakeCtx, particles[0], 0.22);
    drawSparkleParticle(fakeCtx, particles[1], 0.22);
    expect(scaleCalls).toHaveLength(2);
    expect(scaleCalls[0][0]).toBeCloseTo(scaleCalls[0][1], 6);
    expect(scaleCalls[1][0]).toBeCloseTo(scaleCalls[1][1], 6);
    expect(fills).toHaveLength(2);
    expect(arc).not.toHaveBeenCalled();
  });

  it('creates alternating harvest leaves, acorns, and mini pie slices that rotate flat in 2D without glow or gleam dots', () => {
    const scaleCalls: Array<[number, number]> = [];
    const fills: string[] = [];
    const arc = vi.fn();
    let currentFillStyle = '';

    const fakeCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: (x: number, y: number) => scaleCalls.push([x, y]),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      closePath: vi.fn(),
      arc,
      fill: () => fills.push(currentFillStyle),
      set globalAlpha(_value: number) {},
      set fillStyle(value: string) {
        currentFillStyle = value;
      },
      get fillStyle() {
        return currentFillStyle;
      },
    } as unknown as CanvasRenderingContext2D;

    const particles = createSparkleParticles(
      400,
      800,
      ['#C85A28', '#D49129', '#A62B2B', '#854122'],
      0,
      () => 0.25,
      { x: 145, y: 310 },
      'harvest',
    );
    expect(particles.some((p) => p.shape === 'mapleLeaf')).toBe(true);
    expect(particles.some((p) => p.shape === 'oakLeaf')).toBe(true);
    expect(particles.some((p) => p.shape === 'acorn')).toBe(true);
    expect(particles.some((p) => p.shape === 'pieSlice')).toBe(true);

    // Draw mapleLeaf (0), oakLeaf (1), acorn (2), and pieSlice (3)
    drawSparkleParticle(fakeCtx, particles[0], 0.22);
    drawSparkleParticle(fakeCtx, particles[1], 0.22);
    drawSparkleParticle(fakeCtx, particles[2], 0.22);
    drawSparkleParticle(fakeCtx, particles[3], 0.22);

    expect(scaleCalls).toHaveLength(4);
    for (const [sx, sy] of scaleCalls) {
      expect(sx).toBeCloseTo(sy, 6);
    }
    expect(fills.length).toBeGreaterThanOrEqual(4);
    expect(arc).toHaveBeenCalledTimes(1); // Only the pie slice whipped cream dollop
  });

  it('skips creating a canvas when prefers-reduced-motion: reduce is active', () => {
    const createElement = vi.fn();
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: true }),
    });
    vi.stubGlobal('document', { createElement });

    fireSparkleBurst(['#D96B88']);
    expect(createElement).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
