interface EmojiParticle {
  kind: "emoji";
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  age: number;
  life: number;
  gravity: number;
  wobblePhase: number;
  wobbleAmp: number;
}

interface SparkleParticle {
  kind: "sparkle";
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  age: number;
  life: number;
  isStar: boolean;
}

interface ShockwaveRing {
  kind: "ring";
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  age: number;
  life: number;
  lineWidth: number;
}

interface HeroGhost {
  kind: "hero";
  sprite: HTMLCanvasElement;
  x: number;
  y: number;
  age: number;
  life: number;
}

type EffectItem = EmojiParticle | SparkleParticle | ShockwaveRing | HeroGhost;

const SPARKLE_COLORS = ["#ffffff", "#ffeb3b", "#ffd1dc", "#fda4af"];

const createEmojiSprite = (emoji: string): HTMLCanvasElement => {
  const spriteSize = 96;
  const off = document.createElement("canvas");
  off.width = spriteSize;
  off.height = spriteSize;
  const ctx = off.getContext("2d");
  if (ctx) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '72px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText(emoji, spriteSize / 2, spriteSize / 2 + 4);
  }
  return off;
};

export class EmojiBurstEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private items: EffectItem[] = [];
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private rafId: number | null = null;
  private lastTime = 0;
  private width = 0;
  private height = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.resize();
  }

  resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  private getSprite(emoji: string): HTMLCanvasElement {
    const cached = this.spriteCache.get(emoji);
    if (cached) return cached;
    const sprite = createEmojiSprite(emoji);
    this.spriteCache.set(emoji, sprite);
    return sprite;
  }

  burst = (emoji: string, originX: number, originY: number, intensity = 1) => {
    const sprite = this.getSprite(emoji);

    // 2 expanding shockwave rings
    this.items.push(
      {
        kind: "ring",
        x: originX,
        y: originY,
        radius: 14,
        maxRadius: 155 * intensity,
        age: 0,
        life: 0.48,
        lineWidth: 4,
      },
      {
        kind: "ring",
        x: originX,
        y: originY,
        radius: 8,
        maxRadius: 220 * intensity,
        age: 0,
        life: 0.65,
        lineWidth: 2,
      },
    );

    // Hero giant pop ghost
    this.items.push({
      kind: "hero",
      sprite,
      x: originX,
      y: originY,
      age: 0,
      life: 0.55,
    });

    // 38 multi-depth ballistic emoji particles (upward fountain + full-screen radial spread)
    const count = Math.round(38 * intensity);
    for (let i = 0; i < count; i += 1) {
      const isFountain = i < count * 0.62;
      const angle = isFountain
        ? -Math.PI / 2 + (Math.random() - 0.5) * 2.15
        : Math.random() * Math.PI * 2;
      const speed = isFountain
        ? 340 + Math.random() * 520
        : 180 + Math.random() * 440;

      const depthRoll = Math.random();
      const size =
        depthRoll > 0.78
          ? 44 + Math.random() * 18
          : depthRoll > 0.35
            ? 28 + Math.random() * 14
            : 18 + Math.random() * 9;

      this.items.push({
        kind: "emoji",
        sprite,
        x: originX + (Math.random() - 0.5) * 18,
        y: originY + (Math.random() - 0.5) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isFountain ? 140 : 40),
        size,
        rotation: (Math.random() - 0.5) * 0.8,
        vRot: (Math.random() - 0.5) * 7.5,
        age: 0,
        life: 1.05 + Math.random() * 0.75,
        gravity: 780 + Math.random() * 340,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 12 + Math.random() * 24,
      });
    }

    // 26 fast sparkles & 4-point stars
    const sparkleCount = Math.round(26 * intensity);
    for (let i = 0; i < sparkleCount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 160 + Math.random() * 460;
      this.items.push({
        kind: "sparkle",
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 80,
        radius: 2.5 + Math.random() * 3.5,
        color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
        age: 0,
        life: 0.55 + Math.random() * 0.45,
        isStar: i % 3 === 0,
      });
    }

    if (this.rafId === null) {
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const dist = i % 2 === 0 ? r * 1.9 : r * 0.55;
      const a = (i * Math.PI) / 4;
      const px = x + Math.cos(a) * dist;
      const py = y + Math.sin(a) * dist;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  private loop = (now: number) => {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    const ctx = this.ctx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);

    const alive: EffectItem[] = [];

    for (const item of this.items) {
      item.age += dt;
      if (item.age >= item.life) continue;
      alive.push(item);

      const t = item.age / item.life;

      if (item.kind === "ring") {
        const ease = 1 - Math.pow(1 - t, 3);
        const r = item.radius + (item.maxRadius - item.radius) * ease;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.65;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1, item.lineWidth * (1 - t));
        ctx.beginPath();
        ctx.arc(item.x, item.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (item.kind === "hero") {
        const ease = 1 - Math.pow(1 - t, 3);
        const scale = 0.45 + ease * 2.1;
        const size = 64 * scale;
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
        ctx.drawImage(item.sprite, item.x - size / 2, item.y - ease * 36 - size / 2, size, size);
        ctx.restore();
      } else if (item.kind === "sparkle") {
        item.vx *= 0.96;
        item.vy = item.vy * 0.96 + 420 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = item.color;
        if (item.isStar) {
          this.drawStar(ctx, item.x, item.y, item.radius * (1 - t * 0.4));
        } else {
          ctx.beginPath();
          ctx.arc(item.x, item.y, item.radius * (1 - t * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        item.vx *= 0.985;
        item.vy += item.gravity * dt;
        item.x += item.vx * dt + Math.sin(item.age * 7 + item.wobblePhase) * item.wobbleAmp * dt;
        item.y += item.vy * dt;
        item.rotation += item.vRot * dt;

        const popIn = Math.min(1, item.age / 0.09);
        const fadeOut = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
        const drawSize = item.size * (0.4 + 0.6 * popIn);

        ctx.save();
        ctx.globalAlpha = Math.max(0, fadeOut);
        ctx.translate(item.x, item.y);
        ctx.rotate(item.rotation);
        ctx.drawImage(item.sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }
    }

    this.items = alive;

    if (this.items.length > 0) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      ctx.clearRect(0, 0, this.width, this.height);
      this.rafId = null;
    }
  };

  destroy = () => {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.items = [];
    this.spriteCache.clear();
  };
}
