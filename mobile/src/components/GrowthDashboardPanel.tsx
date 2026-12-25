import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';
import { colors, fonts, heroNames, pressFeedback, radius, typography } from '../theme/theme';
import { GrowthDashboard } from '../types/chat';

export function GrowthDashboardPanel({ onBack }: { onBack?: () => void }) {
  const { api } = useAccount();
  const [dashboard, setDashboard] = useState<GrowthDashboard>();
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    api.growthDashboard(14)
      .then(d => { if (active) setDashboard(d); })
      .catch(e => { if (active) setError(errorText(e)); });
    return () => { active = false; };
  }, [api]);

  return (
    <View style={{ gap: 12 }}>
      {!!onBack && (
        <Pressable onPress={onBack} hitSlop={6} style={({ pressed }) => [s.backBtn, pressed && pressFeedback]}>
          <Text style={s.backText}>← 返回聊天设置</Text>
        </Pressable>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {dashboard ? (
        <>
          <View style={s.kpiRow}>
            <View style={s.kpi}>
              <Text style={s.kpiNum}>{dashboard.active.dau}</Text>
              <Text style={s.tiny}>DAU (24h)</Text>
            </View>
            <View style={s.kpi}>
              <Text style={s.kpiNum}>{dashboard.active.wau}</Text>
              <Text style={s.tiny}>WAU (7d)</Text>
            </View>
            <View style={s.kpi}>
              <Text style={[s.kpiNum, { color: colors.primary }]}>{dashboard.active.waec}</Text>
              <Text style={s.tiny}>核心活跃 WAEC</Text>
            </View>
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
                <View style={s.barBg}>
                  <View style={[s.barFill, { width: `${Math.min(100, stage.rateFromStart * 100)}%` }]} />
                </View>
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
      ) : !error ? (
        <Text style={s.note}>正在加载数据概览…</Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  backBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: radius.lg, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { fontFamily: fonts.serif, color: colors.ink, fontSize: 16, fontWeight: '600' },
  note: { ...typography.bodyMuted, fontVariant: ['tabular-nums'] },
  tiny: { ...typography.caption, fontVariant: ['tabular-nums'] },
  mint: { color: colors.primaryText, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpi: { flex: 1, backgroundColor: colors.surfaceSubtle, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', gap: 4 },
  kpiNum: { fontFamily: fonts.serif, color: colors.ink, fontSize: 24, fontWeight: '600', fontVariant: ['tabular-nums'] },
  barBg: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted },
  barFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
});
