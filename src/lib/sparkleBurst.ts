export const SPARKLE_SIZES_PX = [18, 14, 19, 15, 14, 14, 12, 13] as const;
export const SPARKLE_DURATION_MS = 1800;
const SPARKLE_CENTER_GLEAM_COLOR = '#FFF8F2';
const SPARKLE_CENTER_GLEAM_OPACITY = 0.8;
const FRAME_MS = 1000 / 40;
const VELOCITY_DECAY = 0.9;
const GRAVITY_PX_PER_FRAME = 0.8;

export type FlatBurstShape = 'sparkle' | 'snowflake';

export interface SparkleOrigin {
  x: number;
  y: number;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  shape: FlatBurstShape;
  startAngleDeg: number;
  spinDeg: number;
  bornAt: number;
  durationMs: number;
}

export interface SparkleEnvelope {
  scale: number;
  opacity: number;
}

/** Computes particle scale and opacity across a normalized 0..1 lifetime. */
export function evaluateSparkleEnvelope(progress: number): SparkleEnvelope {
  const t = Math.max(0, Math.min(1, progress));
  const peakT = 0.22;
  const peakScale = 1.14;

  if (t <= peakT) {
    const u = t / peakT;
    const easeOut = 1 - (1 - u) * (1 - u);
    return {
      scale: 0.2 + (peakScale - 0.2) * easeOut,
      opacity: Math.min(1, u * 1.4),
    };
  }

  const u = (t - peakT) / (1 - peakT);
  return {
    scale: peakScale + (0.45 - peakScale) * u,
    opacity: Math.max(0, 1 - Math.pow(u, 1.8)),
  };
}

/** Creates one two-wave radial upward burst matching canvas-confetti launch physics. */
export function createSparkleParticles(
  viewportWidth: number,
  viewportHeight: number,
  colors: readonly string[],
  bornAt: number,
  random: () => number = Math.random,
  origin?: SparkleOrigin,
  shape: FlatBurstShape = 'sparkle',
): SparkleParticle[] {
  const palette = colors.length > 0 ? colors : ['#D4B483'];
  const originX = origin ? origin.x : viewportWidth * 0.5;
  const originY = origin ? origin.y : viewportHeight * 0.65;
  const waves = [
    { count: 28, spreadDeg: 90, baseVelocity: 38 },
    { count: 20, spreadDeg: 70, baseVelocity: 46 },
  ];

  const particles: SparkleParticle[] = [];
  let index = 0;

  for (const wave of waves) {
    const halfSpreadRad = ((wave.spreadDeg / 2) * Math.PI) / 180;
    for (let i = 0; i < wave.count; i += 1) {
      const launchAngle = -Math.PI / 2 + (random() * 2 - 1) * halfSpreadRad;
      const velocity = wave.baseVelocity * (0.35 + random() * 0.75);
      const clockwise = index % 2 === 0;
      const spinMagnitude = clockwise
        ? 320 + random() * 90
        : -(310 + random() * 80);

      particles.push({
        x: originX,
        y: originY,
        vx: Math.cos(launchAngle) * velocity,
        vy: Math.sin(launchAngle) * velocity,
        size: SPARKLE_SIZES_PX[index % SPARKLE_SIZES_PX.length],
        color: palette[Math.floor(random() * palette.length)],
        shape,
        startAngleDeg: random() * 360,
        spinDeg: spinMagnitude,
        bornAt,
        durationMs: SPARKLE_DURATION_MS,
      });
      index += 1;
    }
  }

  return particles;
}

/** Advances particle velocity/position cleanly at any display refresh rate. */
export function stepSparkleParticle(particle: SparkleParticle, dtMs: number): void {
  const dtFrames = Math.max(0, dtMs) / FRAME_MS;
  particle.x += particle.vx * dtFrames;
  particle.y += particle.vy * dtFrames;
  const decay = Math.pow(VELOCITY_DECAY, dtFrames);
  particle.vx *= decay;
  particle.vy = particle.vy * decay + GRAVITY_PX_PER_FRAME * dtFrames;
}

function drawSparkleShape(ctx: CanvasRenderingContext2D, color: string, opacity: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.bezierCurveTo(0, -5, 1, -1, 12, 0);
  ctx.bezierCurveTo(1, 1, 0, 5, 0, 12);
  ctx.bezierCurveTo(0, 5, -1, 1, -12, 0);
  ctx.bezierCurveTo(-1, -1, 0, -5, 0, -12);
  ctx.closePath();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
  ctx.globalAlpha = opacity * SPARKLE_CENTER_GLEAM_OPACITY;
  ctx.fillStyle = SPARKLE_CENTER_GLEAM_COLOR;
  ctx.fill();
}

function drawSnowflakeShape(ctx: CanvasRenderingContext2D, color: string, opacity: number): void {
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.75;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let arm = 0; arm < 6; arm += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -11);
    ctx.moveTo(-2.8, -9.4);
    ctx.lineTo(0, -6.8);
    ctx.lineTo(2.8, -9.4);
    ctx.moveTo(-2.2, -5.6);
    ctx.lineTo(0, -3.5);
    ctx.lineTo(2.2, -5.6);
    ctx.stroke();
    ctx.rotate(Math.PI / 3);
  }
}

/** Renders the Little Hours 24x24 particle (sparkle or 6-point snowflake) with flat 2D Z-axis spin only. */
export function drawSparkleParticle(
  ctx: CanvasRenderingContext2D,
  particle: SparkleParticle,
  progress: number,
): void {
  const { scale, opacity } = evaluateSparkleEnvelope(progress);
  if (opacity <= 0.005 || scale <= 0) return;

  const angleRad = ((particle.startAngleDeg + particle.spinDeg * progress) * Math.PI) / 180;
  const unitScale = (particle.size * scale) / 24;

  ctx.save();
  ctx.translate(particle.x, particle.y);
  // Strict 2D in-plane rotation and uniform X/Y scaling (never 3D tilt squashing)
  ctx.rotate(angleRad);
  ctx.scale(unitScale, unitScale);

  if (particle.shape === 'snowflake') {
    drawSnowflakeShape(ctx, particle.color, opacity);
  } else {
    drawSparkleShape(ctx, particle.color, opacity);
  }

  ctx.restore();
}

let activeCanvas: HTMLCanvasElement | null = null;
let activeParticles: SparkleParticle[] = [];
let activeRafId: number | null = null;
let lastFrameTime = 0;

function ensureOverlayCanvas(): HTMLCanvasElement {
  if (!activeCanvas) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '100';
    activeCanvas = canvas;
  }

  activeCanvas.style.filter = 'none';
  if (!document.body.contains(activeCanvas)) {
    document.body.appendChild(activeCanvas);
  }
  return activeCanvas;
}

function cleanupOverlay(): void {
  if (activeRafId !== null) {
    cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  if (activeCanvas && document.body.contains(activeCanvas)) {
    document.body.removeChild(activeCanvas);
  }
}

/** Launches a flat 2D burst (sparkles or snowflakes) on a self-cleaning canvas overlay. */
export function fireSparkleBurst(
  colors: readonly string[],
  origin?: SparkleOrigin,
  shape: FlatBurstShape = 'sparkle',
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = ensureOverlayCanvas();
  const now = performance.now();
  const nextParticles = createSparkleParticles(
    window.innerWidth,
    window.innerHeight,
    colors,
    now,
    Math.random,
    origin,
    shape,
  );
  activeParticles.push(...nextParticles);

  if (activeRafId !== null) return;
  lastFrameTime = now;

  const renderFrame = (timestamp: number) => {
    const dtMs = Math.min(50, Math.max(0, timestamp - lastFrameTime));
    lastFrameTime = timestamp;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      activeParticles = [];
      cleanupOverlay();
      return;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const remaining: SparkleParticle[] = [];
    for (const particle of activeParticles) {
      const progress = (timestamp - particle.bornAt) / particle.durationMs;
      if (progress >= 1) continue;
      stepSparkleParticle(particle, dtMs);
      drawSparkleParticle(ctx, particle, Math.max(0, progress));
      remaining.push(particle);
    }

    activeParticles = remaining;
    if (activeParticles.length > 0) {
      activeRafId = requestAnimationFrame(renderFrame);
    } else {
      cleanupOverlay();
    }
  };

  activeRafId = requestAnimationFrame(renderFrame);
}
