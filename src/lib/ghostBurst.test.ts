import { describe, expect, it, vi } from 'vitest';
import {
  createGhostConfigs,
  createHeartConfigs,
  fireGhostBurst,
  fireHeartBurst,
  GHOST_COLORS,
  HEART_SIZES_PX,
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
});
