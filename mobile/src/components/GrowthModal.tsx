import React, { useEffect, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { errorText, sendCode } from '../services/api';
import { useAccount } from '../services/session';
import { colors, heroNames, radius, shadows } from '../theme/theme';
import { CheckinStatus, DailyQuestsStatus, GrowthDashboard, ReferralSummary, ShareCard } from '../types/chat';

async function copyOrShare(text: string): Promise<string> {
  if (Platform.OS === 'web') {
    try {
      const nav = typeof navigator !== 'undefined' ? navigator : undefined;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return '已复制邀请文案，可粘贴给好友。';
      }
    } catch {
      // Fall through to inline copy hint.
    }
    return '请长按或选中上方文案进行复制。';
  }
  await Share.share({ message: text });
  return '已打开系统分享面板。';
}

export function GrowthModalContent({
  onChanged,
  onOpenShareCard,
}: {
  onChanged?: () => void;
  onOpenShareCard?: (card: ShareCard) => void;
}) {
  const { api, isGuest, setHeartsBalance, markBoundPhone, refreshGrowth } = useAccount();
  const [tab, setTab] = useState<'tasks' | 'invite' | 'dashboard'>('tasks');
  const [checkin, setCheckin] = useState<CheckinStatus>();
  const [quests, setQuests] = useState<DailyQuestsStatus>();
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
    if (tab === 'tasks') {
      Promise.all([api.checkin(), api.dailyQuests()])
        .then(([c, q]) => {
          if (!active) return;
          setCheckin(c);
          setQuests(q);
          setHeartsBalance(c.hearts);
        })
        .catch(e => { if (active) setError(errorText(e)); });
    } else if (tab === 'invite') {
      api.referral().then(r => { if (active) setReferral(r); }).catch(e => { if (active) setError(errorText(e)); });
    } else {
      api.growthDashboard(14).then(d => { if (active) setDashboard(d); }).catch(e => { if (active) setError(errorText(e)); });
    }
    return () => { active = false; };
  }, [api, tab, setHeartsBalance]);

  async function doCheckin() {
    if (busy || !checkin || checkin.claimedToday || checkin.completed) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const updated = await api.claimCheckin();
      setCheckin(updated);
      setHeartsBalance(updated.hearts);
      setNotice(`签到成功，已领取「${updated.granted?.label || '每日奖励'}」。`);
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function claimChest() {
    if (busy || !quests?.canClaimChest) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.claimQuestChest();
      setQuests(res.quests);
      setHeartsBalance(res.hearts);
      setNotice(`已领取每日奖励：+${res.reward} 心动值。`);
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function buyFreeze() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.buyStreakFreeze();
      setHeartsBalance(res.hearts);
      setCheckin(prev => prev ? { ...prev, streakFreezes: res.streakFreezes, hearts: res.hearts } : prev);
      setNotice(`兑换成功，当前拥有 ${res.streakFreezes} 张连胜保护卡。`);
      onChanged?.();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function openWeeklyReport() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const card = await api.shareCard('weekly');
      setHeartsBalance(card.hearts);
      onOpenShareCard?.(card);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function shareInvite() {
    if (!referral) return;
    const text = `我在 Nexis 和 AI 搭档边聊边练英/日/韩口语，填写我的邀请码 ${referral.inviteCode}，双方各得 ${referral.rewardPerInvite} 心动值：${referral.shareLink}`;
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
      setNotice('绑定成功，你和好友各获得 150 心动值。');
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
      setNotice('手机号绑定成功，当前进度、记忆和心动值已保留。');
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
        <Pressable onPress={() => setTab('tasks')} style={[s.tab, tab === 'tasks' && s.tabActive]}>
          <Text style={[s.tabText, tab === 'tasks' && s.tabTextActive]}>每日计划</Text>
        </Pressable>
        <Pressable onPress={() => setTab('invite')} style={[s.tab, tab === 'invite' && s.tabActive]}>
          <Text style={[s.tabText, tab === 'invite' && s.tabTextActive]}>邀请与账号</Text>
        </Pressable>
        <Pressable onPress={() => setTab('dashboard')} style={[s.tab, tab === 'dashboard' && s.tabActive]}>
          <Text style={[s.tabText, tab === 'dashboard' && s.tabTextActive]}>数据概览</Text>
        </Pressable>
      </View>

      {!!notice && <Text style={s.mint}>{notice}</Text>}
      {!!error && <Text style={s.error}>{error}</Text>}

      {tab === 'tasks' ? (
        <>
          <View style={s.box}>
            <Text style={s.heading}>七日签到　{checkin ? `${checkin.claimedCount}/${checkin.totalDays}` : ''}</Text>
            <View style={s.stampGrid}>
              {checkin?.rewards.map(r => (
                <View key={r.day} style={[s.stamp, r.claimed && s.stampDone, r.kind === 'freeze' && !r.claimed && s.stampSpecial]}>
                  <Text style={[s.stampDay, r.claimed && s.stampDayDone]}>D{r.day}</Text>
                  <Text style={[s.stampLabel, r.claimed && s.stampLabelDone]}>{r.claimed ? '已签' : r.kind === 'freeze' ? '保护卡' : `+${r.amount}`}</Text>
                </View>
              ))}
            </View>
            <Pressable disabled={busy || !checkin || checkin.claimedToday || checkin.completed}
              onPress={doCheckin}
              style={[s.btnPrimary, (!checkin || checkin.claimedToday || checkin.completed) && s.dim]}>
              <Text style={s.btnText}>
                {checkin?.completed ? '已全部领完' : checkin?.claimedToday ? '今日已签到' : '今日签到'}
              </Text>
            </Pressable>
          </View>

          <View style={s.box}>
            <Text style={s.heading}>每日三小目标　{quests ? `${quests.completedCount}/${quests.totalCount}` : ''}</Text>
            {quests?.quests.map(q => (
              <Text key={q.key} style={[s.note, q.done && s.mint]}>
                {q.done ? '已完成  ' : '未完成  '}{q.title.replace('（+20 ♥）', '（+20）').replace('（+15 ♥）', '（+15）')}
              </Text>
            ))}
            <Pressable disabled={busy || !quests?.canClaimChest}
              onPress={claimChest}
              style={[s.btnPrimary, !quests?.canClaimChest && s.dim]}>
              <Text style={s.btnText}>
                {quests?.chestClaimed ? '今日奖励已领取' : `领取完成奖励 (+${quests?.chestReward ?? 30})`}
              </Text>
            </Pressable>
          </View>

          <View style={s.box}>
            <View style={s.row}>
              <Text style={[s.heading, { flex: 1 }]}>连胜保护卡 · {checkin?.streakFreezes ?? 0} 张</Text>
              <Pressable disabled={busy} onPress={buyFreeze} style={s.btnSecondary}>
                <Text style={s.btnSecText}>80 心动值兑换</Text>
              </Pressable>
            </View>
            <Text style={s.tiny}>漏签 1 天时自动生效，为你保留连续记录。签到第 3 天也免费赠送 1 张。</Text>
          </View>

          <Pressable disabled={busy} onPress={openWeeklyReport} style={s.weeklyBtn}>
            <Text style={s.weeklyBtnText}>生成本周学习卡片 (+10)</Text>
          </Pressable>
        </>
      ) : tab === 'invite' ? (
        <>
          {isGuest && (
            <View style={s.box}>
              <Text style={s.heading}>绑定手机号（保留全部进度）</Text>
              <Text style={s.note}>当前为游客体验账号，绑定手机号后跨设备登录不丢记忆、穿搭与心动值。</Text>
              <TextInput value={phone} onChangeText={setPhone} maxLength={11} keyboardType="phone-pad"
                placeholder="11 位测试号码" placeholderTextColor={colors.inkMuted} style={s.input} />
              <View style={s.row}>
                <TextInput value={otp} onChangeText={setOtp} maxLength={6} keyboardType="number-pad"
                  placeholder="6 位验证码" placeholderTextColor={colors.inkMuted} style={[s.input, { flex: 1 }]} />
                <Pressable disabled={busy || wait > 0} onPress={sendBindCode} style={s.btnSecondary}>
                  <Text style={s.btnSecText}>{wait ? `${wait}s` : '获取验证码'}</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => setConsent(v => !v)}>
                <Text style={s.tiny}>{consent ? '已勾选  ' : '未勾选  '}同意演示使用协议与隐私说明</Text>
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
              已邀请 {referral?.invitedCount ?? 0} 人 · 累计获赠 {referral?.totalHeartsEarned ?? 0} 心动值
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
                  autoCapitalize="characters" placeholder="输入例如 NX1A2B3C" placeholderTextColor={colors.inkMuted}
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
            <View style={s.kpi}><Text style={[s.kpiNum, { color: colors.primary }]}>{dashboard.active.waec}</Text><Text style={s.tiny}>核心活跃 WAEC</Text></View>
          </View>
          <View style={s.box}>
            <Text style={s.heading}>账号与传播（近 {dashboard.windowDays} 天）</Text>
            <Text style={s.note}>
              总账号 {dashboard.totals.accounts}（正式 {dashboard.totals.registeredAccounts} / 游客 {dashboard.totals.guestAccounts}） · 在效会员 {dashboard.totals.vipActive}
            </Text>
            <Text style={s.note}>
              分享卡 {dashboard.viral.shareCardsGenerated} 次 · 裂变绑定 {dashboard.viral.referralsRedeemed} 人 · 预估 K 因子 {dashboard.viral.estimatedKFactor}
            </Text>
          </View>
          <View style={s.box}>
            <Text style={s.heading}>转化漏斗</Text>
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
          {dashboard.multilingual && (
            <View style={s.box}>
              <Text style={s.heading}>三语学习分布</Text>
              {(['en-US', 'ja-JP', 'ko-KR'] as const).map(code => {
                const row = dashboard.multilingual![code];
                const totalAccounts = Math.max(1, dashboard.totals.accounts);
                const label = code === 'ja-JP' ? '日语' : code === 'ko-KR' ? '韩语' : '英语';
                return (
                  <View key={code} style={{ gap: 4 }}>
                    <View style={s.row}>
                      <Text style={[s.note, { flex: 1 }]}>{label}</Text>
                      <Text style={s.tiny}>
                        账号 {row.accounts} · 练习 {row.practices} 句 · 试听 {row.teasers} 次
                      </Text>
                    </View>
                    <View style={s.barBg}>
                      <View style={[s.barFill, { width: `${Math.min(100, (row.accounts / totalAccounts) * 100)}%` }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {dashboard.otomeLoops && (
            <View style={s.box}>
              <Text style={s.heading}>留存与互动组件</Text>
              <Text style={s.note}>
                落地访客 {dashboard.otomeLoops.landingVisitors} 人（转化 {(dashboard.otomeLoops.landingToSignupRate * 100).toFixed(1)}%） · 开场试听 {dashboard.otomeLoops.voiceTeasersPlayed} 次
              </Text>
              <Text style={s.note}>
                7 日签到 {dashboard.otomeLoops.checkinsClaimed} 次（{dashboard.otomeLoops.checkinUsers} 人） · 每日奖励 {dashboard.otomeLoops.questChestsClaimed} 次
              </Text>
              <Text style={s.note}>
                保护卡兑换 {dashboard.otomeLoops.streakFreezesPurchased} 张 · 海报导出 {dashboard.otomeLoops.postersDownloaded} 次
              </Text>
            </View>
          )}
          {(Boolean(dashboard.channels?.length) || Boolean(dashboard.heroPopularity?.length)) && (
            <View style={s.box}>
              <Text style={s.heading}>获客渠道 &amp; 热门角色 Top 3</Text>
              {dashboard.channels?.slice(0, 3).map(ch => (
                <Text key={ch.channel} style={s.tiny}>
                  渠道「{ch.channel}」 · 落地 {ch.landings} / 注册 {ch.signups}（{(ch.conversionRate * 100).toFixed(1)}%）
                </Text>
              ))}
              {dashboard.heroPopularity?.slice(0, 3).map(h => (
                <Text key={h.avatarCode} style={s.tiny}>
                  角色「{heroNames[h.avatarCode] || h.avatarCode}」 · 试听 {h.teasers} / 注册 {h.signups}
                </Text>
              ))}
            </View>
          )}
          <View style={s.box}>
            <Text style={s.heading}>实验分桶概况</Text>
            {Object.entries(dashboard.experiments).map(([key, bucket]) => (
              <Text key={key} style={s.tiny}>
                {key} · 对照 {bucket.control.users} 人 / 实验 {bucket.treatment.users} 人
              </Text>
            ))}
          </View>
        </>
      ) : (
        <Text style={s.note}>正在加载数据概览…</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: 4, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: radius.sm },
  tabActive: { backgroundColor: colors.surface, ...shadows.soft },
  tabText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '500' },
  tabTextActive: { color: colors.ink, fontWeight: '600' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: radius.lg, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stampGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stamp: { minWidth: 58, flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: radius.sm, paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: colors.border, gap: 2 },
  stampSpecial: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  stampDone: { backgroundColor: colors.surfaceAccent, borderColor: colors.primary },
  stampDay: { color: colors.inkMuted, fontSize: 10, fontWeight: '600' },
  stampDayDone: { color: colors.primaryText },
  stampLabel: { color: colors.ink, fontSize: 11, fontWeight: '600' },
  stampLabelDone: { color: colors.primaryText },
  heading: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  code: { color: colors.primary, fontSize: 24, fontWeight: '700', letterSpacing: 2, textAlign: 'center', paddingVertical: 4 },
  note: { color: colors.inkSecondary, fontSize: 13, lineHeight: 20 },
  tiny: { color: colors.inkMuted, fontSize: 12, lineHeight: 18 },
  mint: { color: colors.primaryText, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  input: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, color: colors.ink, borderRadius: radius.sm, paddingHorizontal: 12, height: 42 },
  btnPrimary: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  btnText: { color: colors.inkInverse, fontWeight: '600', fontSize: 14 },
  btnSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.sm, paddingHorizontal: 12, height: 38, justifyContent: 'center' },
  btnSecText: { color: colors.ink, fontWeight: '600', fontSize: 12 },
  weeklyBtn: { backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  weeklyBtnText: { color: colors.primaryText, fontWeight: '600', fontSize: 14 },
  dim: { opacity: 0.45 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center', gap: 4 },
  kpiNum: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  barBg: { height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted },
  barFill: { height: 5, borderRadius: 3, backgroundColor: colors.primary },
});
