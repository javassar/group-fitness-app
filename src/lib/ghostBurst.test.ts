import { describe, expect, it, vi } from 'vitest';
import {
  clearFloatingBursts,
  createBalloonConfigs,
  createGhostConfigs,
  createHeartConfigs,
  fireBalloonBurst,
  fireGhostBurst,
  fireHeartBurst,
  GHOST_COLORS,
  HEART_SIZES_PX,
  BALLOON_SIZES_PX,
} from './ghostBurst';

describe('ghostBurst', () => {
  it('spawns 8-12 ghosts from the button coordinates that scale up past the top edge', () => {
    const configs = createGhostConfigs(400, 800, { x: 145, y: 310 });
    expect(configs.length).toBeGreaterThanOrEqual(8);
    expect(configs.length).toBeLessThanOrEqual(12);

    for (const cfg of configs) {
      expect(Math.abs(cfg.x - 145)).toBeLessThanOrEqual(14);
      expect(Math.abs(cfg.y - 310)).toBeLessThanOrEqual(8);
      expect(cfg.y + cfg.rise).toBeLessThan(-50);
      expect(cfg.endScale).toBeGreaterThanOrEqual(1.4);
      expect(cfg.endScale).toBeLessThanOrEqual(1.8);
      expect(cfg.delayMs).toBeGreaterThanOrEqual(0);
      expect(cfg.delayMs).toBeLessThanOrEqual(250);
      expect(cfg.durationMs).toBeGreaterThanOrEqual(1600);
      expect(cfg.durationMs).toBeLessThanOrEqual(2200);
      expect(GHOST_COLORS).toContain(cfg.color);
    }
  });

  it('creates 14-24px Valentine hearts rising upward and outward from the button', () => {
    const colors = ['#C93452', '#EE8CA3', '#9E2B44', '#D99B78'];
    const configs = createHeartConfigs(400, 800, colors, { x: 145, y: 310 });
    expect(configs.length).toBeGreaterThanOrEqual(12);
    for (const cfg of configs) {
      expect(HEART_SIZES_PX).toContain(cfg.sizePx);
      expect(cfg.sizePx).toBeGreaterThanOrEqual(14);
      expect(cfg.sizePx).toBeLessThanOrEqual(24);
      expect(cfg.rise).toBeLessThan(-180);
      expect(colors).toContain(cfg.color);
    }
  });

  it('skips spawning DOM elements when prefers-reduced-motion: reduce is active', () => {
    const createElement = vi.fn();
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: true }),
    });
    vi.stubGlobal('document', { createElement });

    fireGhostBurst({ x: 145, y: 310 });
    fireHeartBurst(['#C93452'], { x: 145, y: 310 });
    expect(createElement).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });

  it('clears active floating layers cleanly when clearFloatingBursts is called', () => {
    const children: unknown[] = [];
    const layer = {
      className: '',
      childElementCount: 0,
      parentNode: null as unknown,
      setAttribute: vi.fn(),
      appendChild: vi.fn((el: unknown) => {
        children.push(el);
        layer.childElementCount = children.length;
      }),
      remove: vi.fn(() => {
        layer.parentNode = null;
      }),
    };
    const body = {
      contains: vi.fn((node: unknown) => node === layer && layer.parentNode === body),
      appendChild: vi.fn(() => {
        layer.parentNode = body;
      }),
    };
    const fakeEl = () => ({
      className: '',
      style: { setProperty: vi.fn() },
      appendChild: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      remove: vi.fn(() => {
        children.pop();
        layer.childElementCount = children.length;
      }),
    });
    vi.stubGlobal('window', {
      innerWidth: 400,
      innerHeight: 800,
      matchMedia: () => ({ matches: false }),
      setTimeout: vi.fn(() => 1),
      clearTimeout: vi.fn(),
    });
    vi.stubGlobal('document', {
      body,
      createElement: vi.fn((tag: string) => (tag === 'div' ? layer : fakeEl())),
      createElementNS: vi.fn(() => ({ setAttribute: vi.fn(), appendChild: vi.fn() })),
    });

    fireGhostBurst({ x: 145, y: 310 });
    expect(layer.parentNode).toBe(body);
    expect(layer.childElementCount).toBe(10);

    clearFloatingBursts();
    expect(layer.childElementCount).toBe(0);
    expect(layer.parentNode).toBeNull();

    vi.unstubAllGlobals();
  });

  it('creates floating birthday balloon configs and respects reduced motion', () => {
    const colors = ['#F2B5C4', '#F7E396', '#A9CFE0', '#C9B3DC'];
    const configs = createBalloonConfigs(400, 800, colors, { x: 145, y: 310 });
    expect(configs).toHaveLength(12);
    for (const cfg of configs) {
      expect(BALLOON_SIZES_PX).toContain(cfg.sizePx);
      expect(cfg.y + cfg.rise).toBeLessThan(-50);
      expect(cfg.durationMs).toBeGreaterThanOrEqual(2600);
      expect(cfg.endScale).toBeLessThanOrEqual(1.2);
      expect(colors).toContain(cfg.color);
    }

    const createElement = vi.fn();
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal('document', { createElement });
    fireBalloonBurst(colors, { x: 145, y: 310 });
    expect(createElement).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
