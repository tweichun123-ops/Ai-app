import { Platform } from 'react-native';
import type { ShareCard } from '../types/chat';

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
  grad.addColorStop(1, '#F2ECE2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Subtle warm ambient circle
  const glow = ctx.createRadialGradient(W * 0.78, H * 0.16, 40, W * 0.78, H * 0.16, 380);
  glow.addColorStop(0, 'rgba(166, 99, 87, 0.06)');
  glow.addColorStop(1, 'rgba(166, 99, 87, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Crisp double editorial frame
  ctx.strokeStyle = '#D4CBBF';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = '#E8E1D7';
  ctx.lineWidth = 1;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  // Top-left rarity badge pill
  const badge = card.rarityLabel || 'NEXIS 纪念卡';
  ctx.font = '600 24px sans-serif';
  const bw = ctx.measureText(badge).width + 48;
  ctx.fillStyle = '#EDF2EF';
  ctx.fillRect(104, 118, bw, 50);
  ctx.strokeStyle = '#2F5246';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(104, 118, bw, 50);
  ctx.fillStyle = '#2F5246';
  ctx.fillText(badge, 128, 152);

  // Clean top-right wordmark
  ctx.fillStyle = '#5A534C';
  ctx.font = '600 24px sans-serif';
  ctx.fillText('NEXIS', W - 184, 152);

  // Subtitle
  ctx.fillStyle = '#A66357';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(card.subtitle, 104, 260);

  // Title
  ctx.fillStyle = '#1F1C1A';
  ctx.font = '700 58px sans-serif';
  let y = 355;
  for (const row of wrapText(ctx, card.title, W - 208).slice(0, 2)) {
    ctx.fillText(row, 104, y);
    y += 76;
  }

  // Thin terracotta accent bar
  ctx.fillStyle = '#A66357';
  ctx.fillRect(104, y - 16, 92, 4);
  y += 58;

  // Target-language quote
  ctx.fillStyle = '#1F1C1A';
  ctx.font = 'italic 36px sans-serif';
  for (const row of wrapText(ctx, card.quoteEn, W - 208).slice(0, 4)) {
    ctx.fillText(row, 104, y);
    y += 54;
  }

  y += 28;
  ctx.fillStyle = '#5A534C';
  ctx.font = '32px sans-serif';
  for (const row of wrapText(ctx, card.quoteZh, W - 208).slice(0, 5)) {
    ctx.fillText(row, 104, y);
    y += 50;
  }

  // Companion signature
  ctx.fillStyle = '#6E655D';
  ctx.font = '500 26px sans-serif';
  ctx.fillText(`— ${card.companionName} · Nexis 三语陪伴`, 104, H - 255);

  // Clean footer invite card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(104, H - 210, W - 208, 110);
  ctx.strokeStyle = '#D4CBBF';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(104, H - 210, W - 208, 110);
  ctx.fillStyle = '#2F5246';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(`邀请码  ${card.inviteCode}`, 136, H - 156);
  ctx.fillStyle = '#5A534C';
  ctx.font = '23px sans-serif';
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
