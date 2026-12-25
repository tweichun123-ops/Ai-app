import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { invitation } from './invites';

const channelId = 'companion';
const identifier = 'nexis.daily';
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
export const remoteSupported = !!projectId;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: false, shouldSetBadge: false }),
});

async function allow() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(channelId, {
      name: '搭档消息', importance: Notifications.AndroidImportance.DEFAULT, sound: null,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  if (!existing.granted && !(await Notifications.requestPermissionsAsync()).granted) {
    throw new Error('通知未授权，请在系统设置中允许 Nexis 通知。');
  }
}

export async function remoteToken() {
  await allow();
  if (!projectId) throw new Error('此版本未配置远程推送。');
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export async function cancel() {
  await Notifications.cancelScheduledNotificationAsync(identifier);
}

export async function current(owner: string): Promise<number | null> {
  const row = (await Notifications.getAllScheduledNotificationsAsync()).find(item => item.identifier === identifier);
  if (!row) return null;
  if (row.content.data?.owner !== owner || !(await Notifications.getPermissionsAsync()).granted) {
    await cancel();
    return null;
  }
  return Number(row.content.data.hour);
}

export async function schedule(owner: string, hour: number) {
  await allow();
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title: 'Nexis', body: invitation(hour), data: { owner, hour, kind: 'invitation' } },
    trigger: { channelId, hour, minute: 0, repeats: true },
  });
}

export async function preview(hour: number) {
  await allow();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Nexis', body: invitation(hour), data: { kind: 'invitation' } },
    trigger: { channelId },
  });
}

export function watch(owner: string, openChat: () => void) {
  void current(owner).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(({ notification }) => {
    const data = notification.request.content.data;
    if (data?.kind === 'invitation' && (!data.owner || data.owner === owner)) openChat();
  });
  return () => sub.remove();
}
