import type {
  ArenaRenderer,
  ArenaSyncPayload,
  ShotOrigin,
} from './arena/arenaTypes';
import type { GamePhase, SectorId } from './types';

interface MobileLaser {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  color: string;
  life: number;
  maxLife: number;
}

interface MobileWave {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

interface MobileSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

const SECTOR_THEMES: Record<
  SectorId,
  { skyTop: string; skyMid: string; skyBottom: string; accent: string; secondary: string }
> = {
  1: {
    skyTop: '#030b16',
    skyMid: '#071b30',
    skyBottom: '#0c2a42',
    accent: '#3dc5bd',
    secondary: '#d1b675',
  },
  2: {
    skyTop: '#0a0b18',
    skyMid: '#1a1b32',
    skyBottom: '#2d2434',
    accent: '#d1b675',
    secondary: '#f59e0b',
  },
  3: {
    skyTop: '#050c1a',
    skyMid: '#0e2240',
    skyBottom: '#163556',
    accent: '#38bdf8',
    secondary: '#a855f7',
  },
  4: {
    skyTop: '#0d0714',
    skyMid: '#241128',
    skyBottom: '#331727',
    accent: '#f97316',
    secondary: '#d1b675',
  },
};

/**
 * Featherweight 2D Canvas renderer for mobile & coarse-pointer devices (< 1024px).
 * Zero Three.js bundle cost, zero WebGL shader compilation, zero idle CPU usage
 * on Welcome/Auth/Menu screens, and crisp Pad-to-Gate laser VFX during active play.
 */
export class MobileArenaCanvas implements ArenaRenderer {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private backdropCanvas: HTMLCanvasElement;
  private resizeObserver: ResizeObserver;

  private width = 390;
  private height = 844;
  private dpr = 1;
  private phase: GamePhase = 'title';
  private sectorId: SectorId = 1;
  private vaultSolved = false;
  private disposed = false;

  private rafId = 0;
  private lastTs = 0;
  private lastRenderTs = 0;
  private animTime = 0;
  private surgeFlash = 0;
  private shakeTimer = 0;
  private highFpsUntil = 0;

  private lasers: MobileLaser[] = [];
  private waves: MobileWave[] = [];
  private sparks: MobileSpark[] = [];

  constructor(container: HTMLElement) {
    this.container = container;
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.setAttribute('data-testid', 'arena-canvas');
    container.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.backdropCanvas = document.createElement('canvas');

    this.handleResize();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  public syncState(payload: ArenaSyncPayload): void {
    if (this.disposed) return;
    const prevSector = this.sectorId;
    const prevPhase = this.phase;
    this.phase = payload.phase;
    this.sectorId = payload.sectorId;

    if (prevSector !== this.sectorId) {
      this.rebuildBackdrop();
    }

    if (this.phase === 'playing') {
      this.startLoop();
    } else {
      if (prevPhase !== this.phase) {
        this.stopLoop();
      }
      this.renderFrame(0);
    }
  }

  public triggerShotEffect(
    slotIndex: number,
    kind: 'correct' | 'wrong' | 'sector_clear' | 'timeout',
    origin?: ShotOrigin,
  ): void {
    if (this.disposed) return;
    const rect = this.canvas.getBoundingClientRect();
    const { cx, cy } = this.getGateCenter();

    let startX = slotIndex % 2 === 0 ? this.width * 0.28 : this.width * 0.72;
    let startY = this.height * 0.78;
    if (origin && rect.width > 0 && rect.height > 0) {
      startX = Math.max(16, Math.min(this.width - 16, origin.clientX - rect.left));
      startY = Math.max(this.height * 0.52, Math.min(this.height - 16, origin.clientY - rect.top));
    }

    const color =
      kind === 'wrong' || kind === 'timeout'
        ? '#d95338'
        : kind === 'sector_clear'
          ? '#d1b675'
          : '#34c759';

    this.lasers.push({
      startX,
      startY,
      endX: cx,
      endY: cy,
      color,
      life: 0.28,
      maxLife: 0.28,
    });

    this.waves.push({
      x: cx,
      y: cy,
      color,
      life: 0.44,
      maxLife: 0.44,
    });

    const count = kind === 'sector_clear' ? 24 : 16;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 75 + Math.random() * 145;
      this.sparks.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color,
        size: 2 + Math.random() * 2.5,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }

    this.surgeFlash = kind === 'wrong' || kind === 'timeout' ? 0.85 : 1;
    this.shakeTimer = kind === 'wrong' || kind === 'timeout' ? 0.22 : 0.12;
    this.highFpsUntil = performance.now() + 750;
    this.startLoop();
  }

  public setVaultSolved(solved: boolean): void {
    this.vaultSolved = solved;
    if (solved) {
      this.surgeFlash = 1;
      this.highFpsUntil = performance.now() + 850;
      this.startLoop();
    } else if (this.phase !== 'playing') {
      this.renderFrame(0);
    }
  }

  public setExternalHoveredSlot(_slotIndex: number | null): void {
    // No-op on touch mobile
  }

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    this.resizeObserver.disconnect();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  private getGateCenter(): { cx: number; cy: number; radius: number } {
    const cx = this.width * 0.5;
    const cy = this.height * 0.46;
    const radius = Math.min(this.width * 0.27, this.height * 0.145, 118);
    return { cx, cy, radius };
  }

  private handleResize(): void {
    if (this.disposed) return;
    this.width = Math.max(this.container.clientWidth || window.innerWidth, 1);
    this.height = Math.max(this.container.clientHeight || window.innerHeight, 1);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.backdropCanvas.width = this.canvas.width;
    this.backdropCanvas.height = this.canvas.height;

    this.rebuildBackdrop();
    this.renderFrame(0);
  }

  private rebuildBackdrop(): void {
    const bctx = this.backdropCanvas.getContext('2d', { alpha: false });
    if (!bctx) return;

    const w = this.width;
    const h = this.height;
    const theme = SECTOR_THEMES[this.sectorId];

    bctx.save();
    bctx.scale(this.dpr, this.dpr);

    // 1. Deep cyber-citadel gradient sky
    const sky = bctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.55, theme.skyMid);
    sky.addColorStop(1, theme.skyBottom);
    bctx.fillStyle = sky;
    bctx.fillRect(0, 0, w, h);

    // 2. Soft atmospheric halo behind the Harmonic Gate
    const { cx, cy, radius } = this.getGateCenter();
    const halo = bctx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius * 2.5);
    halo.addColorStop(0, `${theme.accent}33`);
    halo.addColorStop(0.5, `${theme.secondary}14`);
    halo.addColorStop(1, 'rgba(3, 11, 22, 0)');
    bctx.fillStyle = halo;
    bctx.fillRect(0, 0, w, h);

    // 3. Minimal crisp starfield (deterministic, zero allocation per frame)
    bctx.fillStyle = 'rgba(242, 238, 230, 0.45)';
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 97 + this.sectorId * 53) % 100) * 0.01 * w;
      const sy = ((i * 61 + this.sectorId * 29) % 58) * 0.01 * h;
      const r = i % 3 === 0 ? 1.3 : 0.8;
      bctx.fillRect(sx, sy, r, r);
    }

    // 4. Clean geometric cyber-city skyline silhouette along lower horizon
    const horizonY = h * 0.68;
    bctx.fillStyle = '#040e1a';
    bctx.fillRect(0, horizonY, w, h - horizonY);

    const towerCount = 12;
    const slotW = w / towerCount;
    for (let i = 0; i < towerCount; i++) {
      const towerW = slotW * (0.68 + ((i * 17) % 5) * 0.06);
      const towerH = 38 + ((i * 37 + this.sectorId * 23) % 86);
      const tx = i * slotW + (slotW - towerW) * 0.5;
      const ty = horizonY - towerH;

      bctx.fillStyle = i % 2 === 0 ? '#071728' : '#051120';
      bctx.fillRect(tx, ty, towerW, towerH + 12);

      // Subtle lit accent windows
      bctx.fillStyle = i % 3 === 0 ? `${theme.secondary}55` : `${theme.accent}45`;
      for (let wy = ty + 8; wy < horizonY - 6; wy += 12) {
        bctx.fillRect(tx + 4, wy, Math.max(4, towerW - 8), 2);
      }
    }

    // 5. Perspective floor grid lines converging toward gate
    bctx.strokeStyle = `${theme.accent}24`;
    bctx.lineWidth = 1;
    bctx.beginPath();
    for (let i = -5; i <= 5; i++) {
      bctx.moveTo(cx + i * 26, horizonY);
      bctx.lineTo(cx + i * (w * 0.22), h);
    }
    for (let row = 1; row <= 5; row++) {
      const y = horizonY + Math.pow(row / 5, 1.55) * (h - horizonY);
      bctx.moveTo(0, y);
      bctx.lineTo(w, y);
    }
    bctx.stroke();

    bctx.restore();
  }

  private startLoop(): void {
    if (this.rafId || this.disposed) return;
    this.lastTs = performance.now();
    this.lastRenderTs = 0;
    const loop = (now: number) => {
      if (this.disposed) return;
      const hasActiveVfx =
        this.lasers.length > 0 ||
        this.waves.length > 0 ||
        this.sparks.length > 0 ||
        this.surgeFlash > 0.01 ||
        now < this.highFpsUntil;

      // Stay completely idle on non-playing screens once VFX finish
      if (this.phase !== 'playing' && !hasActiveVfx) {
        this.rafId = 0;
        return;
      }

      // 60fps during shots/VFX, battery-saving 30fps during calm ambient idle
      const minIntervalMs = hasActiveVfx ? 15 : 33;
      if (now - this.lastRenderTs >= minIntervalMs) {
        const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
        this.lastTs = now;
        this.lastRenderTs = now;
        this.renderFrame(dt);
      }
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  private stopLoop(): void {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private renderFrame(dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.animTime += dt;
    this.surgeFlash = Math.max(0, this.surgeFlash - dt * 2.4);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    const w = this.width;
    const h = this.height;
    const theme = SECTOR_THEMES[this.sectorId];
    const gateColor = this.vaultSolved ? '#34c759' : theme.accent;
    const { cx, cy, radius } = this.getGateCenter();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Subtle micro-shake on impact
    if (this.shakeTimer > 0) {
      const mag = this.shakeTimer * 18;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Blit pre-cached backdrop in a single GPU copy
    ctx.drawImage(this.backdropCanvas, 0, 0, w, h);

    // 2. Sovereign Harmonic Gate (concentric rotating rings + faceted core)
    const pulse = 1 + Math.sin(this.animTime * 2.2) * 0.03 + this.surgeFlash * 0.08;
    const gateR = radius * pulse;

    // Outer ambient glow
    const coreGlow = ctx.createRadialGradient(cx, cy, gateR * 0.1, cx, cy, gateR * 1.45);
    coreGlow.addColorStop(0, `${gateColor}${this.vaultSolved ? '66' : '38'}`);
    coreGlow.addColorStop(0.55, `${gateColor}18`);
    coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, gateR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Concentric rings
    ctx.strokeStyle = `${gateColor}cc`;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, gateR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.animTime * 0.45);
    ctx.strokeStyle = `${theme.secondary}99`;
    ctx.lineWidth = 2;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.arc(0, 0, gateR * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.animTime * 0.65);
    ctx.strokeStyle = `${gateColor}aa`;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, gateR * 0.63, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Faceted Harmonic Core hexagon/icosahedron
    const coreR = gateR * 0.34;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(a) * coreR;
      const py = Math.sin(a) * coreR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = `${gateColor}44`;
    ctx.fill();
    ctx.strokeStyle = '#f2eee6cc';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Inner core facet lines
    ctx.beginPath();
    for (let i = 0; i < 6; i += 2) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * coreR, Math.sin(a) * coreR);
    }
    ctx.strokeStyle = `${gateColor}aa`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    // 3. Laser beams from tapped Answer Pad button -> Sovereign Harmonic Gate
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.life -= dt;
      if (l.life <= 0) {
        this.lasers.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0, l.life / l.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = 10 * alpha + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(l.startX, l.startY);
      ctx.lineTo(l.endX, l.endY);
      ctx.stroke();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 3 * alpha + 1;
      ctx.beginPath();
      ctx.moveTo(l.startX, l.startY);
      ctx.lineTo(l.endX, l.endY);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Expanding shockwave rings at the Harmonic Gate
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      wave.life -= dt;
      if (wave.life <= 0) {
        this.waves.splice(i, 1);
        continue;
      }
      const progress = 1 - wave.life / wave.maxLife;
      const r = gateR * (0.3 + progress * 1.35);
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = wave.color;
      ctx.lineWidth = 4 * (1 - progress) + 1;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Lightweight burst sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.94;
      s.vy *= 0.94;
      const alpha = Math.max(0, s.life / s.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }
}
