export const GHOST_COLORS = ['#F5F0E6', '#DDD4F0'] as const;
export const HEART_SIZES_PX = [14, 18, 22, 16, 24, 20] as const;
const SVG_NS = 'http://www.w3.org/2000/svg';
const GHOST_BODY_PATH =
  'M5 17 C5 9.8 10 4 16 4 C22 4 27 9.8 27 17 C27 22 28.2 26.5 28 30 C27.8 32.8 25.2 33.4 23.5 31.2 C22.2 29.5 20.6 29.5 19.4 31.5 C18 33.6 16.8 33.6 16 31.4 C15.2 33.6 14 33.6 12.6 31.5 C11.4 29.5 9.8 29.5 8.5 31.2 C6.8 33.4 4.2 32.8 4 30 C3.8 26.5 5 22 5 17 Z';
const HEART_PATH =
  'M12 21.35 L10.55 20.03 C5.4 15.36 2 12.28 2 8.5 C2 5.42 4.42 3 7.5 3 C9.24 3 10.91 3.81 12 5.09 C13.09 3.81 14.76 3 16.5 3 C19.58 3 22 5.42 22 8.5 C22 12.28 18.6 15.36 13.45 20.04 L12 21.35 Z';

export interface GhostOrigin {
  x: number;
  y: number;
}

export interface GhostParticleConfig {
  x: number;
  y: number;
  dx: number;
  rise: number;
  sway: number;
  tiltDeg: number;
  endScale: number;
  delayMs: number;
  durationMs: number;
  color: string;
  sizePx?: number;
}

/** Computes randomized parameters for a burst of 10 upward-growing floating ghosts. */
export function createGhostConfigs(
  viewportWidth: number,
  viewportHeight: number,
  origin?: GhostOrigin,
  random: () => number = Math.random,
): GhostParticleConfig[] {
  const count = 10;
  const originX = origin ? origin.x : viewportWidth * 0.5;
  const originY = origin ? origin.y : viewportHeight * 0.65;
  const riseDistance = -(originY + 95);
  const configs: GhostParticleConfig[] = [];

  for (let i = 0; i < count; i += 1) {
    const spreadRatio = count > 1 ? i / (count - 1) - 0.5 : 0;
    const dx = spreadRatio * 200 + (random() * 2 - 1) * 28;
    const swaySign = i % 2 === 0 ? 1 : -1;
    const sway = swaySign * (18 + random() * 14);
    const tiltDeg = swaySign * (7 + random() * 8);

    configs.push({
      x: originX + (random() * 2 - 1) * 14,
      y: originY + (random() * 2 - 1) * 8,
      dx,
      rise: riseDistance - random() * 35,
      sway,
      tiltDeg,
      endScale: 1.4 + random() * 0.4,
      delayMs: Math.round(random() * 250),
      durationMs: Math.round(1650 + random() * 500),
      color: GHOST_COLORS[i % GHOST_COLORS.length],
    });
  }

  return configs;
}

/** Computes randomized parameters for floating 14-24px Valentine hearts rising upward & outward. */
export function createHeartConfigs(
  viewportWidth: number,
  viewportHeight: number,
  colors: readonly string[],
  origin?: GhostOrigin,
  random: () => number = Math.random,
): GhostParticleConfig[] {
  const palette = colors.length > 0 ? colors : ['#C93452'];
  const count = 18;
  const originX = origin ? origin.x : viewportWidth * 0.5;
  const originY = origin ? origin.y : viewportHeight * 0.65;
  const configs: GhostParticleConfig[] = [];

  for (let i = 0; i < count; i += 1) {
    const spreadRatio = count > 1 ? i / (count - 1) - 0.5 : 0;
    const dx = spreadRatio * 240 + (random() * 2 - 1) * 32;
    const swaySign = i % 2 === 0 ? 1 : -1;
    const sway = swaySign * (12 + random() * 16);
    const tiltDeg = swaySign * (10 + random() * 12);

    configs.push({
      x: originX + (random() * 2 - 1) * 14,
      y: originY + (random() * 2 - 1) * 8,
      dx,
      rise: -(210 + random() * 140),
      sway,
      tiltDeg,
      endScale: 1.05 + random() * 0.2,
      delayMs: Math.round(random() * 220),
      durationMs: Math.round(1350 + random() * 450),
      color: palette[i % palette.length],
      sizePx: HEART_SIZES_PX[i % HEART_SIZES_PX.length],
    });
  }

  return configs;
}

function buildGhostSvg(color: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '32');
  svg.setAttribute('height', '36');
  svg.setAttribute('viewBox', '0 0 32 36');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const body = document.createElementNS(SVG_NS, 'path');
  body.setAttribute('d', GHOST_BODY_PATH);
  body.setAttribute('fill', color);
  body.setAttribute('fill-opacity', '0.92');
  svg.appendChild(body);

  const features: ReadonlyArray<{ cx: string; cy: string; rx: string; ry: string }> = [
    { cx: '12.2', cy: '15.2', rx: '1.7', ry: '2.2' },
    { cx: '19.8', cy: '15.2', rx: '1.7', ry: '2.2' },
    { cx: '16', cy: '20.2', rx: '1.7', ry: '2.2' },
  ];
  for (const feat of features) {
    const eyeOrMouth = document.createElementNS(SVG_NS, 'ellipse');
    eyeOrMouth.setAttribute('cx', feat.cx);
    eyeOrMouth.setAttribute('cy', feat.cy);
    eyeOrMouth.setAttribute('rx', feat.rx);
    eyeOrMouth.setAttribute('ry', feat.ry);
    eyeOrMouth.setAttribute('fill', '#1A1526');
    svg.appendChild(eyeOrMouth);
  }

  return svg;
}

function buildHeartSvg(color: string, sizePx: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(sizePx));
  svg.setAttribute('height', String(sizePx));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', HEART_PATH);
  path.setAttribute('fill', color);
  path.setAttribute('fill-opacity', '0.95');
  svg.appendChild(path);

  return svg;
}

let activeLayer: HTMLDivElement | null = null;
const activeCleanups = new Set<() => void>();

function ensureFloatingLayer(): HTMLDivElement {
  if (!activeLayer) {
    const layer = document.createElement('div');
    layer.className = 'ghost-burst-layer';
    layer.setAttribute('aria-hidden', 'true');
    activeLayer = layer;
  }
  if (!document.body.contains(activeLayer)) {
    document.body.appendChild(activeLayer);
  }
  return activeLayer;
}

/** Immediately cancels any active ghost/heart floating particles and removes the overlay layer. */
export function clearFloatingBursts(): void {
  for (const cleanup of Array.from(activeCleanups)) {
    cleanup();
  }
  activeCleanups.clear();
  if (activeLayer && activeLayer.parentNode) {
    activeLayer.remove();
  }
}

function spawnFloatingElements(
  configs: readonly GhostParticleConfig[],
  className: string,
  createSvg: (cfg: GhostParticleConfig) => SVGSVGElement,
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const layer = ensureFloatingLayer();

  for (const cfg of configs) {
    const el = document.createElement('span');
    el.className = className;
    el.style.left = `${cfg.x}px`;
    el.style.top = `${cfg.y}px`;
    el.style.setProperty('--ghost-dx', `${cfg.dx.toFixed(1)}px`);
    el.style.setProperty('--ghost-rise', `${cfg.rise.toFixed(1)}px`);
    el.style.setProperty('--ghost-sway', `${cfg.sway.toFixed(1)}px`);
    el.style.setProperty('--ghost-tilt', `${cfg.tiltDeg.toFixed(1)}deg`);
    el.style.setProperty('--ghost-end-scale', cfg.endScale.toFixed(2));
    el.style.animationDelay = `${cfg.delayMs}ms`;
    el.style.animationDuration = `${cfg.durationMs}ms`;
    el.appendChild(createSvg(cfg));

    let cleaned = false;
    let fallbackTimer = 0;
    const removeElement = () => {
      if (cleaned) return;
      cleaned = true;
      activeCleanups.delete(removeElement);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      el.removeEventListener('animationend', removeElement);
      el.remove();
      if (layer.childElementCount === 0 && layer.parentNode) {
        layer.remove();
      }
    };

    activeCleanups.add(removeElement);
    el.addEventListener('animationend', removeElement);
    fallbackTimer = window.setTimeout(
      removeElement,
      cfg.delayMs + cfg.durationMs + 150
    );
    layer.appendChild(el);
  }
}

/** Launches translucent SVG ghosts emerging from the checkmark and growing as they rise. */
export function fireGhostBurst(origin?: GhostOrigin): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const configs = createGhostConfigs(window.innerWidth, window.innerHeight, origin);
  spawnFloatingElements(configs, 'ghost-burst-item', (cfg) => buildGhostSvg(cfg.color));
}

/** Launches mixed-size 14-24px SVG hearts floating upward and outward from the checkmark. */
export function fireHeartBurst(colors: readonly string[], origin?: GhostOrigin): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const configs = createHeartConfigs(window.innerWidth, window.innerHeight, colors, origin);
  spawnFloatingElements(configs, 'heart-burst-item', (cfg) =>
    buildHeartSvg(cfg.color, cfg.sizePx ?? 18),
  );
}
