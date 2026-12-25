import { invitation } from './invites';

const key = 'nexis.daily';
export const remoteSupported = false;
export async function remoteToken(): Promise<string> { throw new Error('请在手机原生版设置远程推送'); }

function permission() {
  return typeof Notification !== 'undefined' && window.isSecureContext;
}

export async function current(owner: string): Promise<number | null> {
  if (!permission() || Notification.permission !== 'granted') return null;
  const row = JSON.parse(localStorage.getItem(key) || 'null');
  return row?.owner === owner ? row.hour : null;
}

export async function cancel() {
  localStorage.removeItem(key);
  shown?.close();
}

async function allow() {
  if (!permission()) throw new Error('此浏览器不支持通知，请使用 HTTPS 或本机地址。');
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') throw new Error('通知未授权，请在浏览器的网站设置中允许通知。');
}

let shown: Notification | undefined;
function show(body: string, openChat?: () => void) {
  try {
    shown?.close();
    shown = new Notification('Nexis', { body, tag: 'nexis-invitation', silent: true });
    shown.onclick = () => { window.focus(); openChat?.(); shown?.close(); };
  } catch {
    throw new Error('浏览器无法显示系统通知，请使用手机原生版。');
  }
}

export async function schedule(owner: string, hour: number) {
  await allow();
  invitation(hour);
  localStorage.setItem(key, JSON.stringify({ owner, hour }));
}

export async function preview(hour: number) {
  await allow();
  show(invitation(hour));
}

export function watch(owner: string, openChat: () => void) {
  const tick = () => {
    try {
      const row = JSON.parse(localStorage.getItem(key) || 'null');
      if (row?.owner !== owner || !permission() || Notification.permission !== 'granted') return;
      const now = new Date();
      const day = now.toDateString();
      if (now.getHours() !== row.hour || now.getMinutes() >= 15 || localStorage.getItem(key + '.day') === day) return;
      show(invitation(row.hour), openChat);
      localStorage.setItem(key + '.day', day);
    } catch { /* storage or desktop notifications unavailable */ }
  };
  tick();
  const timer = setInterval(tick, 30000);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
    shown?.close();
  };
}
