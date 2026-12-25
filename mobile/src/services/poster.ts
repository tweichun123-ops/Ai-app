import { Platform } from 'react-native';
import type { ShareCard } from '../types/chat';

const SERIF = 'Georgia, "Noto Serif SC", "Songti SC", "STSong", serif';
const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", sans-serif';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let line = '';
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    const candidate = line + ch;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = ch;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function renderPosterCanvas(card: ShareCard): HTMLCanvasElement | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const W = 900;
  const H = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Warm ivory linen paper editorial backdrop (3:4 ratio)
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#FAF7F2');
  grad.addColorStop(1, '#F1EAE0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle warm ambient radial wash
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.16, 40, W * 0.78, H * 0.16, 380);
  glow.addColorStop(0, 'rgba(166, 99, 87, 0.05)');
  glow.addColorStop(1, 'rgba(166, 99, 87, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Quiet hairline double editorial frame
  ctx.strokeStyle = '#E5DDD2';
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, 48, 48, W - 96, H - 96, 18);
  ctx.stroke();
  ctx.strokeStyle = '#EFEAE2';
  ctx.lineWidth = 1;
  drawRoundRect(ctx, 64, 64, W - 128, H - 128, 12);
  ctx.stroke();

  // Top-left borderless tonal badge pill
  const badge = card.kind === 'weekly' ? '每周学习手记' : (card.rarityLabel || 'NEXIS 纪念卡');
  ctx.font = `600 22px ${SANS}`;
  const bw = ctx.measureText(badge).width + 48;
  ctx.fillStyle = '#EBF1ED';
  drawRoundRect(ctx, 104, 118, bw, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#234237';
  ctx.fillText(badge, 128, 150);

  // Editorial top-right wordmark
  ctx.fillStyle = '#5A534C';
  ctx.font = `600 24px ${SERIF}`;
  ctx.fillText('NEXIS', W - 188, 150);

  // Quiet masthead overline
  ctx.fillStyle = '#8B8279';
  ctx.font = `600 18px ${SANS}`;
  ctx.fillText('NEXIS  ·  EDITORIAL NOTE', 104, 240);

  // Subtitle
  ctx.fillStyle = '#7D453B';
  ctx.font = `600 27px ${SANS}`;
  ctx.fillText(card.subtitle, 104, 290);

  // Serif title
  const displayTitle = card.kind === 'weekly' && card.title.includes('战报') ? '本周陪伴与学习手记' : card.title;
  ctx.fillStyle = '#1F1C1A';
  ctx.font = `600 58px ${SERIF}`;
  let y = 378;
  for (const row of wrapText(ctx, displayTitle, W - 208).slice(0, 2)) {
    ctx.fillText(row, 104, y);
    y += 78;
  }

  // Delicate terracotta accent rule
  ctx.fillStyle = '#A66357';
  drawRoundRect(ctx, 104, y - 16, 84, 3, 1.5);
  ctx.fill();
  y += 62;

  // Target-language quote in editorial italic serif
  ctx.fillStyle = '#1F1C1A';
  ctx.font = `italic 36px ${SERIF}`;
  for (const row of wrapText(ctx, card.quoteEn, W - 208).slice(0, 4)) {
    ctx.fillText(row, 104, y);
    y += 56;
  }

  y += 28;
  ctx.fillStyle = '#5A534C';
  ctx.font = `30px ${SANS}`;
  for (const row of wrapText(ctx, card.quoteZh, W - 208).slice(0, 5)) {
    ctx.fillText(row, 104, y);
    y += 50;
  }

  // Companion signature
  ctx.fillStyle = '#6E655D';
  ctx.font = `500 26px ${SERIF}`;
  ctx.fillText(`— ${card.companionName} · Nexis 三语陪伴`, 104, H - 258);

  // Clean rounded white footer invite card
  ctx.fillStyle = '#FFFFFF';
  drawRoundRect(ctx, 104, H - 210, W - 208, 110, 16);
  ctx.fill();
  ctx.strokeStyle = '#DDD5C9';
  ctx.lineWidth = 1;
  drawRoundRect(ctx, 104, H - 210, W - 208, 110, 16);
  ctx.stroke();

  ctx.fillStyle = '#2F5246';
  ctx.font = `600 32px ${SERIF}`;
  ctx.fillText(`邀请码  ${card.inviteCode}`, 136, H - 154);
  ctx.fillStyle = '#5A534C';
  ctx.font = `22px ${SANS}`;
  ctx.fillText('打开 Nexis 填写邀请码，双方各得 150 心动值', 136, H - 118);

  return canvas;
}

export async function downloadPosterPng(card: ShareCard): Promise<boolean> {
  try {
    const canvas = renderPosterCanvas(card);
    if (!canvas) return false;
    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexis-${card.kind}-${card.inviteCode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}

export async function shareOrDownloadPoster(card: ShareCard): Promise<'shared' | 'downloaded' | 'unsupported'> {
  try {
    const canvas = renderPosterCanvas(card);
    if (!canvas) return 'unsupported';
    const filename = `nexis-${card.kind}-${card.inviteCode}.png`;
    if (
      typeof navigator !== 'undefined' &&
      typeof File !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      typeof navigator.share === 'function'
    ) {
      try {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: card.title, text: card.shareText });
            return 'shared';
          }
        }
      } catch {
        // Fall back to direct PNG download if Web Share with files fails or is unavailable.
      }
    }
    const ok = await downloadPosterPng(card);
    return ok ? 'downloaded' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}
