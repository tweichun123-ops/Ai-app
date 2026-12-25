import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { errorText, sendCode } from '../services/api';
import { useAccount } from '../services/session';
import { GrowthDashboard, ReferralSummary } from '../types/chat';

async function copyOrShare(text: string): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : undefined;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return '已复制邀请文案，快去分享给朋友吧！';
      }
    } catch {
      // Fall through to inline copy hint.
    }
    return '请长按或选中上方文案进行复制。';
  }
  await Share.share({ message: text });
  return '已打开系统分享面板。';
}

export function GrowthModalContent({ onChanged }: { onChanged?: () => void }) {
  const { api, isGuest, setHeartsBalance, markBoundPhone, refreshGrowth } = useAccount();
  const [tab, setTab] = useState<'invite' | 'dashboard'>('invite');
  const [referral, setReferral] = useState<ReferralSummary>();
  const [dashboard, setDashboard] = useState<GrowthDashboard>();
  const [friendCode, setFriendCode] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [consent, setConsent] = useState(true);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!wait) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => {
    let active = true;
    setError('');
    if (tab === 'invite') {
      api.referral().then(r => { if (active) setReferral(r); }).catch(e => { if (active) setError(errorText(e)); });
    } else {
      api.growthDashboard(14).then(d => { if (active) setDashboard(d); }).catch(e => { if (active) setError(errorText(e)); });
    }
    return () => { active = false; };
  }, [api, tab]);

  async function shareInvite() {
    if (!referral) return;
    const text = `我在 Nexis 和 AI 搭档边聊边练口语，填写我的邀请码 ${referral.inviteCode}，双方各得 ${referral.rewardPerInvite} 心动值！${referral.shareLink}`;
    try {
      setNotice(await copyOrShare(text));
      void api.track('share_card_copied', { kind: 'referral' });
    } catch {
      setNotice('分享已取消。');
    }
  }

  async function redeem() {
    if (busy || !friendCode.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.redeemReferral(friendCode.trim());
      setReferral(res.referral);
      setHeartsBalance(res.wallet.hearts);
      setFriendCode('');
      setNotice('绑定成功！你和好友各获得 150 心动值。');
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendBindCode() {
    if (busy || wait > 0) return;
    if (!/^\d{11}$/.test(phone)) return setError('请输入 11 位手机号');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await sendCode(phone);
      setWait(res.retryAfterSec);
      setNotice('验证码已发送，请在后端终端查看。');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function bind() {
    if (busy) return;
    if (!/^\d{11}$/.test(phone) || !/^\d{6}$/.test(otp)) return setError('请填写 11 位手机号与 6 位验证码');
    if (!consent) return setError('请先勾选同意协议');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.bindPhone(phone, otp, consent);
      markBoundPhone(res.user);
      await refreshGrowth();
      setPhone('');
      setOtp('');
      setNotice('手机号绑定成功！当前进度、记忆和心动值已永久保留。');
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={s.tabs}>
        <Pressable onPress={() => setTab('invite')} style={[s.tab, tab === 'invite' && s.tabActive]}>
          <Text style={[s.tabText, tab === 'invite' && s.tabTextActive]}>邀请与账号</Text>
        </Pressable>
        <Pressable onPress={() => setTab('dashboard')} style={[s.tab, tab === 'dashboard' && s.tabActive]}>
          <Text style={[s.tabText, tab === 'dashboard' && s.tabTextActive]}>增长看板</Text>
        </Pressable>
      </View>

      {!!notice && <Text style={s.mint}>{notice}</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}

      {tab === 'invite' ? (
        <>
          {isGuest && (
            <View style={s.box}>
              <Text style={s.heading}>升级正式账号（保留全部进度）</Text>
              <Text style={s.note}>当前为游客试聊账号，绑定手机号后跨设备登录不丢记忆、穿搭与心动值。</Text>
              <TextInput value={phone} onChangeText={setPhone} maxLength={11} keyboardType="phone-pad"
                placeholder="11 位测试号码" placeholderTextColor="#aba0bd" style={s.input} />
              <View style={s.row}>
                <TextInput value={otp} onChangeText={setOtp} maxLength={6} keyboardType="number-pad"
                  placeholder="6 位验证码" placeholderTextColor="#aba0bd" style={[s.input, { flex: 1 }]} />
                <Pressable disabled={busy || wait > 0} onPress={sendBindCode} style={s.btnSecondary}>
                  <Text style={s.btnSecText}>{wait ? `${wait}s` : '获取验证码'}</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => setConsent(v => !v)}>
                <Text style={s.tiny}>{consent ? '☑' : '☐'} 同意演示使用协议与隐私说明</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={bind} style={s.btnPrimary}>
                <Text style={s.btnText}>{busy ? '绑定中…' : '确认绑定手机号'}</Text>
              </Pressable>
            </View>
          )}

          <View style={s.box}>
            <Text style={s.heading}>我的专属邀请码</Text>
            <Text selectable style={s.code}>{referral?.inviteCode || '加载中…'}</Text>
            <Text style={s.note}>
              每成功邀请 1 位好友，双方各得 {referral?.rewardPerInvite ?? 150} 心动值。
              已邀请 {referral?.invitedCount ?? 0} 人 · 累计获赠 ♥ {referral?.totalHeartsEarned ?? 0}
            </Text>
            <Pressable disabled={!referral} onPress={shareInvite} style={s.btnPrimary}>
              <Text style={s.btnText}>复制 / 分享邀请文案</Text>
            </Pressable>
          </View>

          {!referral?.referredBy && (
            <View style={s.box}>
              <Text style={s.heading}>填写好友邀请码</Text>
              <View style={s.row}>
                <TextInput value={friendCode} onChangeText={v => setFriendCode(v.toUpperCase())} maxLength={12}
                  autoCapitalize="characters" placeholder="输入例如 NX1A2B3C" placeholderTextColor="#aba0bd"
                  style={[s.input, { flex: 1 }]} />
                <Pressable disabled={busy || !friendCode.trim()} onPress={redeem} style={s.btnSecondary}>
                  <Text style={s.btnSecText}>领取 +150</Text>
                </Pressable>
              </View>
            </View>
          )}
        </>
      ) : dashboard ? (
        <>
          <View style={s.kpiRow}>
            <View style={s.kpi}><Text style={s.kpiNum}>{dashboard.active.dau}</Text><Text style={s.tiny}>DAU (24h)</Text></View>
            <View style={s.kpi}><Text style={s.kpiNum}>{dashboard.active.wau}</Text><Text style={s.tiny}>WAU (7d)</Text></View>
            <View style={s.kpi}><Text style={[s.kpiNum, { color: '#a6e7cd' }]}>{dashboard.active.waec}</Text><Text style={s.tiny}>北极星 WAEC</Text></View>
          </View>
          <View style={s.box}>
            <Text style={s.heading}>账号与病毒传播（近 {dashboard.windowDays} 天）</Text>
            <Text style={s.note}>
              总账号 {dashboard.totals.accounts}（正式 {dashboard.totals.registeredAccounts} / 游客 {dashboard.totals.guestAccounts}） · 在效 VIP {dashboard.totals.vipActive}
            </Text>
            <Text style={s.note}>
              分享卡 {dashboard.viral.shareCardsGenerated} 次 · 裂变绑定 {dashboard.viral.referralsRedeemed} 人 · 预估 K 因子 {dashboard.viral.estimatedKFactor}
            </Text>
          </View>
          <View style={s.box}>
            <Text style={s.heading}>AARRR 转化漏斗</Text>
            {dashboard.funnel.map(stage => (
              <View key={stage.stage} style={{ gap: 4 }}>
                <View style={s.row}>
                  <Text style={[s.note, { flex: 1 }]}>{stage.label}</Text>
                  <Text style={s.mint}>{stage.users} 人（{(stage.rateFromStart * 100).toFixed(1)}%）</Text>
                </View>
                <View style={s.barBg}><View style={[s.barFill, { width: `${Math.min(100, stage.rateFromStart * 100)}%` }]} /></View>
              </View>
            ))}
          </View>
          <View style={s.box}>
            <Text style={s.heading}>A/B 实验分桶概况</Text>
            {Object.entries(dashboard.experiments).map(([key, bucket]) => (
              <Text key={key} style={s.tiny}>
                {key} · 对照 {bucket.control.users} 人 / 实验 {bucket.treatment.users} 人
              </Text>
            ))}
          </View>
        </>
      ) : (
        <Text style={s.note}>正在加载增长看板…</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: '#2d263e', borderRadius: 18, padding: 4 },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 14 },
  tabActive: { backgroundColor: '#ffb8bb' },
  tabText: { color: '#ddd0e8', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#35142b', fontWeight: '700' },
  box: { backgroundColor: '#302940', padding: 14, borderRadius: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { color: '#fff3eb', fontSize: 15, fontWeight: '700' },
  code: { color: '#ffcad0', fontSize: 24, fontWeight: '800', letterSpacing: 2, textAlign: 'center', paddingVertical: 4 },
  note: { color: '#d7cbe4', fontSize: 13, lineHeight: 20 },
  tiny: { color: '#b9aec9', fontSize: 12, lineHeight: 18 },
  mint: { color: '#a6e7cd', fontSize: 13, lineHeight: 19 },
  error: { color: '#ffadb9', fontSize: 13, lineHeight: 19 },
  input: { backgroundColor: '#211d32', color: '#fff', borderRadius: 12, paddingHorizontal: 12, height: 42 },
  btnPrimary: { backgroundColor: '#ffb2b7', borderRadius: 16, paddingVertical: 10, alignItems: 'center' },
  btnText: { color: '#35142b', fontWeight: '700', fontSize: 14 },
  btnSecondary: { backgroundColor: '#4c324a', borderRadius: 12, paddingHorizontal: 12, height: 42, justifyContent: 'center' },
  btnSecText: { color: '#ffcbd0', fontWeight: '600', fontSize: 13 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, backgroundColor: '#302940', borderRadius: 14, paddingVertical: 12, alignItems: 'center', gap: 4 },
  kpiNum: { color: '#fff3eb', fontSize: 22, fontWeight: '800' },
  barBg: { height: 5, borderRadius: 3, backgroundColor: '#ffffff1c' },
  barFill: { height: 5, borderRadius: 3, backgroundColor: '#95e1cf' },
});
