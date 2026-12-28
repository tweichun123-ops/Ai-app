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

  // Twilight rose-gold editorial backdrop (3:4 Xiaohongshu ratio)
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#5a2d49');
  grad.addColorStop(0.45, '#2b1d3d');
  grad.addColorStop(1, '#120f1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.72, H * 0.2, 40, W * 0.72, H * 0.2, 420);
  glow.addColorStop(0, 'rgba(255, 178, 183, 0.28)');
  glow.addColorStop(1, 'rgba(255, 178, 183, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle stars
  ctx.fillStyle = 'rgba(255, 232, 224, 0.45)';
  for (const [sx, sy, r] of [[120, 140, 2.5], [780, 190, 3], [690, 420, 2], [170, 820, 2.5], [740, 760, 2]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Double frame
  ctx.strokeStyle = 'rgba(255, 196, 188, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.strokeStyle = 'rgba(255, 196, 188, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  // Top rarity badge
  const badge = card.rarityLabel || 'NEXIS 纪念卡';
  ctx.font = 'bold 26px sans-serif';
  const bw = ctx.measureText(badge).width + 52;
  ctx.fillStyle = 'rgba(255, 182, 187, 0.2)';
  ctx.fillRect(104, 118, bw, 54);
  ctx.strokeStyle = 'rgba(255, 196, 188, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(104, 118, bw, 54);
  ctx.fillStyle = '#ffd6d1';
  ctx.fillText(badge, 130, 154);

  // Brand mark
  ctx.fillStyle = '#ffb8bf';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('NEXIS ✦', W - 210, 153);

  // Subtitle
  ctx.fillStyle = '#ffc3b5';
  ctx.font = '600 30px sans-serif';
  ctx.fillText(card.subtitle, 104, 260);

  // Title
  ctx.fillStyle = '#fff5ee';
  ctx.font = 'bold 60px sans-serif';
  let y = 355;
  for (const row of wrapText(ctx, card.title, W - 208).slice(0, 2)) {
    ctx.fillText(row, 104, y);
    y += 78;
  }

  // Accent bar
  ctx.fillStyle = '#ff9baf';
  ctx.fillRect(104, y - 16, 110, 5);
  y += 58;

  // Target-language quote
  ctx.fillStyle = '#fff4eb';
  ctx.font = 'italic 36px sans-serif';
  for (const row of wrapText(ctx, card.quoteEn, W - 208).slice(0, 4)) {
    ctx.fillText(row, 104, y);
    y += 54;
  }

  y += 28;
  ctx.fillStyle = '#e5d6ee';
  ctx.font = '32px sans-serif';
  for (const row of wrapText(ctx, card.quoteZh, W - 208).slice(0, 5)) {
    ctx.fillText(row, 104, y);
    y += 50;
  }

  // Companion signature
  ctx.fillStyle = '#ffb8bf';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(`— ${card.companionName} · Nexis 三语 AI 陪伴`, 104, H - 255);

  // Footer viral invite card
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(104, H - 210, W - 208, 110);
  ctx.strokeStyle = 'rgba(166, 231, 205, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(104, H - 210, W - 208, 110);
  ctx.fillStyle = '#a6e7cd';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`邀请码  ${card.inviteCode}`, 136, H - 156);
  ctx.fillStyle = '#efe5f5';
  ctx.font = '24px sans-serif';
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

export async function shareOrDownloadPoster(card: ShareCard): Promise<'shared' | 'downloaded' | 'cancelled' | 'unsupported'> {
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
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return 'cancelled';
        // Fall back to direct PNG download if Web Share with files fails or is unavailable.
      }
    }
    const ok = await downloadPosterPng(card);
    return ok ? 'downloaded' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}
