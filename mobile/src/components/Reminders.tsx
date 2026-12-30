import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAccount } from '../services/session';
import { invites, RemoteStatus } from '../services/invites';
import * as alerts from '../services/notifications';
import { colors, pressFeedback, radius, typography } from '../theme/theme';

export function Reminders() {
  const { api } = useAccount();
  const [hour, setHour] = useState(20);
  const [local, setLocal] = useState<number | null>(null);
  const [remote, setRemote] = useState<RemoteStatus>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const web = Platform.OS === 'web';

  useEffect(() => {
    let live = true;
    Promise.all([alerts.current(api.owner), api.push()]).then(([scheduled, service]) => {
      if (!live) return;
      setRemote(service);
      setLocal(scheduled);
      setHour(service.hour ?? scheduled ?? 20);
    }).catch(() => { if (live) setNotice('无法读取通知设置，请重新打开设置。'); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [api]);

  async function save(mode: 'local' | 'remote' | 'off' | 'test') {
    if (busy || !remote) return;
    setBusy(true);
    setNotice('');
    try {
      if (mode === 'test') {
        await alerts.preview(hour);
        setNotice('已请求显示测试通知，请查看系统通知栏。');
      } else if (mode === 'remote') {
        const token = await alerts.remoteToken();
        if (local !== null) { await alerts.cancel(); setLocal(null); }
        setRemote(await api.push({ token, hour, offsetMinutes: -new Date().getTimezoneOffset() }));
      } else if (mode === 'local') {
        await alerts.schedule(api.owner, hour);
        try {
          if (remote.hour !== null) setRemote(await api.push({ hour: null }));
        } catch (e) {
          await alerts.cancel();
          setLocal(null);
          throw e;
        }
        setLocal(hour);
      } else {
        await alerts.cancel();
        setLocal(null);
        if (remote.hour !== null) setRemote(await api.push({ hour: null }));
      }
    } catch (e) {
      setNotice(e instanceof Error && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '设置失败，请检查通知权限和网络后重试。');
    } finally { setBusy(false); }
  }

  const on = remote?.hour ?? local;
  const kind = remote?.hour != null ? '远程推送' : web ? '网页通知' : '本机通知';
  return <View style={s.box}>
    <Text style={s.title}>主动消息  ·  {busy ? '请稍候' : !remote ? '状态未知' : on ? kind + ' ' + on + ':00' : '未开启'}</Text>
    <Text style={s.note}>每天一条，按本地时间。不显示聊天原文。{web ? '网页需保持打开并登录。' : '本机通知由系统定时发送。'}</Text>
    <View style={s.row}>
      {invites.map(item => <Pressable key={item.hour} accessibilityRole="button"
        accessibilityState={{ selected: hour === item.hour }} disabled={busy}
        style={({ pressed }) => [s.slot, hour === item.hour && s.chosen, pressed && !busy && pressFeedback]}
        onPress={() => { setHour(item.hour); setNotice(''); }}>
        <Text style={[s.time, hour === item.hour && s.timeChosen]}>{item.hour}:00</Text>
      </Pressable>)}
    </View>
    <Text style={s.note}>{invites.find(item => item.hour === hour)?.text}</Text>
    {!!remote && <View style={s.row}>
      <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => save('local')}>
        <Text style={s.link}>{local ? '更新' : '开启'}{web ? '网页通知' : '本机通知'}</Text>
      </Pressable>
      <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => save('test')}>
        <Text style={s.link}>测试通知</Text>
      </Pressable>
      {!!on && <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => save('off')}>
        <Text style={s.link}>关闭推送</Text>
      </Pressable>}
    </View>}
    {remote?.available && alerts.remoteSupported && <>
      <Text style={s.note}>远程推送会将本机推送令牌和时区偏移交给服务端，通过 Expo 投递。每个账号保留一个远程设备。</Text>
      <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => save('remote')}>
        <Text style={s.link}>{remote.hour ? '更新远程推送' : '改用远程推送'}</Text>
      </Pressable>
    </>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={s.note}>{notice}</Text>}
  </View>;
}
const s = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: radius.lg, gap: 10 },
  title: { ...typography.h3, fontSize: 15 },
  note: { ...typography.bodyMuted },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  slot: { paddingVertical: 8, paddingHorizontal: 15, borderRadius: radius.pill, backgroundColor: colors.fillGray },
  chosen: { backgroundColor: colors.appleDark },
  time: { color: colors.ink, fontWeight: '600', fontSize: 13, fontVariant: ['tabular-nums'], letterSpacing: -0.1 },
  timeChosen: { color: colors.inkInverse },
  link: { color: colors.primaryText, fontWeight: '600', fontSize: 13, paddingVertical: 6 },
});
