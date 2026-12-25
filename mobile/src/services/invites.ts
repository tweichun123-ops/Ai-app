export const invites = [
  { hour: 8, text: '早安，今天想做的第一件事是什么？' },
  { hour: 13, text: '午休啦，想一起聊两分钟吗？' },
  { hour: 20, text: '今天过得怎么样？想听你讲一件小事。' },
];
export function invitation(hour: number) {
  const invite = invites.find(item => item.hour === hour);
  if (!invite) throw new Error('请选择提醒时间');
  return invite.text;
}
export type RemoteStatus = { available: boolean; hour: number | null };
export type Registration = { hour: null } | { hour: number; token: string; offsetMinutes: number };
