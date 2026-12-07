import { barcodeBars } from './barcode.ts';
import type { ReceiptRow } from './receipt-model.ts';

/** Everything the share image says, already translated and formatted. */
export interface ShareCard {
  lead: string;
  amount: string;
  verdict: string;
  period: string;
  cta: string;
  receipt: {
    title: string;
    period: string;
    lines: ReceiptRow[];
    subtotal: ReceiptRow;
    payments: ReceiptRow[];
    paid: ReceiptRow | null;
    result: ReceiptRow | null;
    stamp: string | null;
    footer: string;
    seed: number;
  };
}

/** 2:1, the size GitHub and most social sites use for link previews. */
export const CARD_WIDTH = 1280;
export const CARD_HEIGHT = 640;
const SCALE = 2;
const SANS = '"Bricolage Grotesque Variable", ui-sans-serif, system-ui, sans-serif';
const MONO = '"Martian Mono Variable", ui-monospace, monospace';
const LEFT = 80;
const TEXT_WIDTH = 640;
const PAPER = { x: 830, width: 380, padding: 28, tooth: 10, tilt: 1.2 };
/** Space kept free above and below the receipt. */
const MARGIN = 28;
const BARCODE_WIDTH = 150;

interface Palette {
  bg: string;
  ink: string;
  ink2: string;
  ink3: string;
  accent: string;
  paper: string;
  paperInk: string;
  paperMuted: string;
  stamp: string;
}

/** Colours come from the theme tokens in styles.css, so the image matches the dashboard. */
function palette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string): string => {
    const value = css.getPropertyValue(`--color-${name}`).trim();
    if (value === '') throw new Error(`Theme colour --color-${name} is missing`);
    return value;
  };
  return {
    bg: token('bg'),
    ink: token('ink'),
    ink2: token('ink-2'),
    ink3: token('ink-3'),
    accent: token('accent'),
    paper: token('paper'),
    paperInk: token('paper-ink'),
    paperMuted: token('paper-muted'),
    stamp: token('stamp'),
  };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const candidate = line === '' ? word : `${line} ${word}`;
    if (line !== '' && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

/** Like CSS `text-wrap: balance`: same number of lines, but as even as possible, so no word sits alone. */
function balancedWrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const count = wrap(ctx, text, maxWidth).length;
  let low = 0;
  let high = maxWidth;
  while (high - low > 4) {
    const mid = (low + high) / 2;
    if (wrap(ctx, text, mid).length > count) low = mid;
    else high = mid;
  }
  return wrap(ctx, text, high);
}

function glow(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, radius: number, strength: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  ctx.restore();
}

function drawLogo(ctx: CanvasRenderingContext2D, p: Palette, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 32, size / 32);
  ctx.fillStyle = p.paper;
  ctx.fill(new Path2D('M6 4h20v24l-3.33-2.5L19.33 28 16 25.5 12.67 28 9.33 25.5 6 28z'));
  ctx.fillStyle = p.paperInk;
  ctx.beginPath();
  ctx.arc(12.5, 13, 2, 0, Math.PI * 2);
  ctx.arc(19.5, 13, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(11, 19);
  ctx.lineTo(21, 19);
  ctx.stroke();
  ctx.restore();
}

/** Largest size up to `max` at which the text fits the width. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, max: number, width: number): number {
  let size = max;
  ctx.font = font(size);
  while (size > 40 && ctx.measureText(text).width > width) {
    size -= 4;
    ctx.font = font(size);
  }
  return size;
}

function drawHeadline(ctx: CanvasRenderingContext2D, card: ShareCard, p: Palette): void {
  drawLogo(ctx, p, LEFT, 52, 40);
  ctx.fillStyle = p.ink;
  ctx.font = `700 28px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('ghostbill', LEFT + 52, 72);
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = p.ink2;
  ctx.font = `400 32px ${SANS}`;
  let y = 184;
  for (const line of balancedWrap(ctx, card.lead, TEXT_WIDTH - 40)) {
    ctx.fillText(line, LEFT, y);
    y += 42;
  }

  const size = fitSize(ctx, card.amount, (s) => `800 condensed ${s}px ${SANS}`, 156, TEXT_WIDTH);
  y += size * 0.86;
  ctx.fillStyle = p.ink;
  ctx.fillText(card.amount, LEFT - 4, y);

  ctx.font = `500 26px ${SANS}`;
  y += 62;
  for (const line of balancedWrap(ctx, card.verdict, TEXT_WIDTH - 40)) {
    ctx.fillText(line, LEFT, y);
    y += 36;
  }

  ctx.fillStyle = p.ink3;
  ctx.font = `400 18px ${SANS}`;
  ctx.fillText(card.period, LEFT, CARD_HEIGHT - 84);
  ctx.fillStyle = p.accent;
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText(card.cta, LEFT, CARD_HEIGHT - 52);
}

type Item =
  | { kind: 'center'; text: string; font: string; muted: boolean; height: number }
  | { kind: 'row'; row: ReceiptRow; font: string; height: number }
  | { kind: 'rule'; double: boolean; height: number }
  | { kind: 'barcode'; height: number };

const ROW = 25;
const mono = (weight: number, size: number): string => `${weight} semi-condensed ${size}px ${MONO}`;

function receiptItems(ctx: CanvasRenderingContext2D, r: ShareCard['receipt']): Item[] {
  const rule = (double = false): Item => ({ kind: 'rule', double, height: 18 });
  const footerFont = mono(400, 13);
  ctx.font = footerFont;
  // The price-source footer is longer than the paper is wide, so it wraps like it does on screen.
  const footer = balancedWrap(ctx, r.footer, PAPER.width - PAPER.padding * 2).map(
    (text): Item => ({ kind: 'center', text, font: footerFont, muted: true, height: 20 }),
  );
  const row = (value: ReceiptRow, bold = false, size = 15): Item => ({ kind: 'row', row: value, font: mono(bold ? 700 : 400, size), height: ROW + (size - 15) * 2 });
  return [
    { kind: 'center', text: r.title, font: mono(800, 19), muted: false, height: 30 },
    { kind: 'center', text: 'ghostbill', font: mono(400, 14), muted: true, height: 26 },
    { kind: 'center', text: r.period, font: mono(400, 14), muted: true, height: 30 },
    rule(),
    ...r.lines.map((l) => row(l)),
    rule(),
    row(r.subtotal, true),
    ...(r.paid === null ? [] : [rule(), ...r.payments.map((l) => row(l)), row(r.paid, true)]),
    ...(r.result === null ? [] : [rule(true), row(r.result, true, 17)]),
    { kind: 'barcode', height: 64 },
    ...footer,
  ];
}

function paperPath(height: number): Path2D {
  const { width, tooth } = PAPER;
  const path = new Path2D();
  path.moveTo(0, 0);
  path.lineTo(width, 0);
  path.lineTo(width, height);
  for (let x = width; x > 0; x -= tooth * 2) {
    path.lineTo(x - tooth, height + tooth);
    path.lineTo(x - tooth * 2, height);
  }
  path.closePath();
  return path;
}

function drawRule(ctx: CanvasRenderingContext2D, p: Palette, y: number, double: boolean): void {
  const { width, padding } = PAPER;
  ctx.save();
  ctx.strokeStyle = p.paperInk;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 2;
  ctx.setLineDash(double ? [] : [6, 4]);
  for (const offset of double ? [-2, 3] : [0]) {
    ctx.beginPath();
    ctx.moveTo(padding, y + offset);
    ctx.lineTo(width - padding, y + offset);
    ctx.stroke();
  }
  ctx.restore();
}

const STAMP_FONT = `800 condensed 22px ${SANS}`;

function stampWidth(ctx: CanvasRenderingContext2D, text: string): number {
  ctx.font = STAMP_FONT;
  return ctx.measureText(text).width + 24;
}

function drawStamp(ctx: CanvasRenderingContext2D, p: Palette, text: string, x: number, y: number): void {
  const width = stampWidth(ctx, text);
  ctx.save();
  ctx.font = STAMP_FONT;
  ctx.translate(x - width / 2, y);
  ctx.rotate((-10 * Math.PI) / 180);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = p.stamp;
  ctx.fillStyle = p.stamp;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-width / 2, -18, width, 36, 6);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

function drawBarcode(ctx: CanvasRenderingContext2D, p: Palette, seed: number, y: number, width: number): void {
  const { bars, total } = barcodeBars(seed);
  const scale = width / total;
  ctx.fillStyle = p.paperInk;
  for (const bar of bars) ctx.fillRect(PAPER.padding + bar.x * scale, y, bar.width * scale, 34);
}

function drawItem(ctx: CanvasRenderingContext2D, p: Palette, item: Item, y: number, r: ShareCard['receipt']): void {
  const { width, padding } = PAPER;
  if (item.kind === 'rule') return drawRule(ctx, p, y + item.height / 2, item.double);
  if (item.kind === 'barcode') {
    // A long stamp ("CHECK YOUR PLAN") is tilted, so the barcode gives way to keep them apart.
    const room = r.stamp === null ? BARCODE_WIDTH : width - padding * 2 - stampWidth(ctx, r.stamp) - 36;
    drawBarcode(ctx, p, r.seed, y + 16, Math.min(BARCODE_WIDTH, room));
    if (r.stamp !== null) drawStamp(ctx, p, r.stamp, width - padding - 6, y + 34);
    return;
  }
  ctx.font = item.font;
  ctx.textBaseline = 'middle';
  const mid = y + item.height / 2;
  if (item.kind === 'center') {
    ctx.fillStyle = item.muted ? p.paperMuted : p.paperInk;
    ctx.textAlign = 'center';
    ctx.fillText(item.text, width / 2, mid);
  } else {
    ctx.fillStyle = p.paperInk;
    ctx.textAlign = 'left';
    ctx.fillText(item.row.label, padding, mid);
    ctx.textAlign = 'right';
    ctx.fillText(item.row.value, width - padding, mid);
  }
  ctx.textAlign = 'left';
}

function drawReceipt(ctx: CanvasRenderingContext2D, r: ShareCard['receipt'], p: Palette): void {
  const items = receiptItems(ctx, r);
  const height = PAPER.padding * 2 + items.reduce((s, item) => s + item.height, 0);
  // Centred on the card, and shrunk if a long bill would run off the bottom.
  const full = height + PAPER.tooth;
  const scale = Math.min(1, (CARD_HEIGHT - MARGIN * 2) / full);
  ctx.save();
  ctx.translate(PAPER.x + PAPER.width / 2, CARD_HEIGHT / 2 - 6);
  ctx.rotate((PAPER.tilt * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.translate(-PAPER.width / 2, -full / 2);
  ctx.save();
  ctx.shadowColor = 'rgb(0 0 0 / 0.65)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = p.paper;
  ctx.fill(paperPath(height));
  ctx.restore();
  let y = PAPER.padding;
  for (const item of items) {
    drawItem(ctx, p, item, y, r);
    y += item.height;
  }
  ctx.restore();
}

async function loadFonts(card: ShareCard): Promise<void> {
  const sample = `${card.lead} ${card.amount} ${card.verdict} ${card.receipt.title}`;
  await Promise.all([
    document.fonts.load(`800 156px ${SANS}`, sample),
    document.fonts.load(`400 32px ${SANS}`, sample),
    document.fonts.load(`400 15px ${MONO}`, sample),
    document.fonts.load(`700 15px ${MONO}`, sample),
  ]);
}

/** Draws the share image and returns it as a PNG. */
export async function renderShareCard(card: ShareCard): Promise<Blob> {
  await loadFonts(card);
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * SCALE;
  canvas.height = CARD_HEIGHT * SCALE;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('Canvas 2D is not available in this browser');
  ctx.scale(SCALE, SCALE);
  const p = palette();
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  glow(ctx, p.accent, 1080, 80, 620, 0.16);
  glow(ctx, p.accent, PAPER.x + PAPER.width / 2, 400, 300, 0.12);
  drawHeadline(ctx, card, p);
  drawReceipt(ctx, card.receipt, p);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob === null ? reject(new Error('Could not encode the image')) : resolve(blob)), 'image/png');
  });
}
