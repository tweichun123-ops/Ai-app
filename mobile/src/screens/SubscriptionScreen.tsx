import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Card } from '../components/Card';
import { GradientButton } from '../components/GradientButton';
import { HeartPoints } from '../components/HeartPoints';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';
import { vipBannerImage } from '../theme/assets';
import { colors, fonts, pressFeedback, radius, typography } from '../theme/theme';
import { VipPlan, VipPlansPayload } from '../types/chat';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Subscription'>;
type Cycle = 'monthly' | 'yearly' | 'lifetime';

export function SubscriptionScreen({ navigation }: Props) {
  const { api, setHeartsBalance, setVipActive } = useAccount();
  const [payload, setPayload] = useState<VipPlansPayload>();
  const [selectedPlan, setSelectedPlan] = useState<VipPlan['planCode']>('deep_guard');
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const data = await api.vipPlans();
      setPayload(data);
      setHeartsBalance(data.hearts);
      setVipActive(data.subscription.active);
      void api.track('vip_paywall_viewed', { valueAnchor: data.vipValueAnchor, active: data.subscription.active });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, [api, setHeartsBalance, setVipActive]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  function choosePlan(plan: VipPlan) {
    setSelectedPlan(plan.planCode);
    setNotice('');
    if (plan.planCode === 'eternal_vow') setCycle('lifetime');
    else if (cycle === 'lifetime') setCycle('monthly');
    else if (plan.planCode !== 'deep_guard' && cycle === 'yearly') setCycle('monthly');
    void api.track('vip_plan_selected', { planCode: plan.planCode });
  }

  async function submit(billingCycle: 'trial' | Cycle) {
    if (busy || !payload) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const targetPlan = billingCycle === 'trial' ? 'deep_guard' : selectedPlan;
      const result = await api.subscribeVip(targetPlan, billingCycle);
      setHeartsBalance(result.wallet.hearts);
      setVipActive(result.subscription.active);
      setPayload(prev => prev ? { ...prev, subscription: result.subscription, hearts: result.wallet.hearts } : prev);
      setNotice(billingCycle === 'trial' ? '已开启 7 天免费体验，全衣橱穿搭已解锁。' : '会员权益已生效，额外获赠 200 心动值。');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const sub = payload?.subscription;
  const anchored = payload?.vipValueAnchor === 'treatment';

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      <View style={s.bar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={({ pressed }) => pressed && pressFeedback}>
          <Text style={s.link}>← 返回</Text>
        </Pressable>
        <HeartPoints value={payload?.hearts ?? 0} />
      </View>

      <Text style={s.kicker}>NEXIS 会员</Text>
      <Text style={s.title}>会员方案与权益</Text>
      <View style={s.heroBanner}>
        <Image source={vipBannerImage} resizeMode="cover" accessible={false} style={s.heroBannerImg} />
      </View>

      {sub?.active && (
        <View style={s.statusBanner}>
          <Text style={s.statusTitle}>当前已开通：{sub.planName || '会员'}</Text>
          <Text style={s.statusNote}>
            {sub.expiresAt ? `有效期至 ${sub.expiresAt.slice(0, 10)}` : '永久有效'}
            {sub.allClosetIncluded ? ' · 全部衣橱已解锁' : ''}
          </Text>
        </View>
      )}

      {sub?.trialEligible && (
        <View style={s.trialCard}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={s.trialTitle}>畅享会员 · 7 天免费体验</Text>
            <Text style={s.note}>免费体验全衣橱穿搭、无限通话与三语自由切换。</Text>
          </View>
          <GradientButton disabled={busy} title={busy ? '处理中…' : '免费体验 7 天'} onPress={() => submit('trial')} />
        </View>
      )}

      {payload?.plans.map(plan => {
        const active = selectedPlan === plan.planCode;
        const showYearly = plan.planCode === 'deep_guard' && !!plan.priceYearly;
        return (
          <Pressable key={plan.planCode} onPress={() => choosePlan(plan)}
            style={({ pressed }) => pressed && pressFeedback}>
            <Card glow={active}>
              <View style={s.planTop}>
                <Text style={s.planName}>{plan.name}</Text>
                {!!plan.badge && <Text style={s.badge}>{plan.badge}</Text>}
              </View>
              <View style={s.priceRow}>
                <Text style={s.price}>
                  {plan.price.symbol}
                  {showYearly && cycle === 'yearly' ? plan.priceYearly!.value : plan.price.value}
                </Text>
                <Text style={s.period}>
                  {showYearly && cycle === 'yearly' ? plan.priceYearly!.period : plan.price.period}
                </Text>
              </View>
              {showYearly && anchored && (
                <Text style={s.anchor}>年付立省 ¥49 · 含价值 ¥969 全衣橱限定穿搭</Text>
              )}
              {showYearly && (
                <View style={s.cycleRow}>
                  <Pressable onPress={() => { setSelectedPlan('deep_guard'); setCycle('monthly'); }}
                    style={({ pressed }) => [s.cyclePill, active && cycle === 'monthly' && s.cycleActive, pressed && pressFeedback]}>
                    <Text style={[s.cycleText, active && cycle === 'monthly' && s.cycleTextActive]}>按月 ¥129</Text>
                  </Pressable>
                  <Pressable onPress={() => { setSelectedPlan('deep_guard'); setCycle('yearly'); }}
                    style={({ pressed }) => [s.cyclePill, active && cycle === 'yearly' && s.cycleActive, pressed && pressFeedback]}>
                    <Text style={[s.cycleText, active && cycle === 'yearly' && s.cycleTextActive]}>按年 ¥1499</Text>
                  </Pressable>
                </View>
              )}
              <View style={s.features}>
                {plan.features.map(item => (
                  <Text key={item} style={s.feature}>·  {item}</Text>
                ))}
                {plan.allClosetIncluded && (
                  <Text style={s.featureHighlight}>·  全衣橱精选 / 限定穿搭免费穿戴</Text>
                )}
              </View>
            </Card>
          </Pressable>
        );
      })}

      {!!notice && <Text accessibilityLiveRegion="polite" style={s.success}>{notice}</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}

      <GradientButton
        variant={selectedPlan === 'eternal_vow' ? 'premium' : 'primary'}
        disabled={busy || !payload}
        title={busy ? '请稍候…' : (payload?.cta || '确认开通会员')}
        onPress={() => submit(selectedPlan === 'eternal_vow' ? 'lifetime' : cycle)}
      />
      <Text style={s.footer}>人民币计价 · 演示环境不发起真实扣款 · 开通即赠 200 心动值</Text>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 44, paddingBottom: 42, paddingHorizontal: 18, gap: 14 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: colors.primaryText, fontSize: 14, fontWeight: '500', paddingVertical: 6 },
  kicker: { ...typography.overline },
  title: { ...typography.display },
  heroBanner: { width: '100%', aspectRatio: 2.2, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  heroBannerImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  note: { ...typography.bodyMuted },
  statusBanner: { padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceAccent, gap: 4 },
  statusTitle: { color: colors.primaryText, fontWeight: '600', fontSize: 15 },
  statusNote: { color: colors.inkSecondary, fontSize: 13 },
  trialCard: { padding: 16, borderRadius: radius.lg, backgroundColor: colors.surfaceWarm, gap: 12 },
  trialTitle: { fontFamily: fonts.serif, color: colors.ink, fontSize: 17, fontWeight: '600' },
  planTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { fontFamily: fonts.serif, color: colors.ink, fontSize: 18, fontWeight: '600' },
  badge: { color: colors.primaryText, backgroundColor: colors.surfaceAccent, fontSize: 11, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  price: { fontFamily: fonts.serif, color: colors.ink, fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  period: { color: colors.inkMuted, fontSize: 13 },
  anchor: { color: colors.accentText, fontSize: 12, fontWeight: '600', marginTop: 4 },
  cycleRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cyclePill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  cycleActive: { backgroundColor: colors.primarySoft },
  cycleText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  cycleTextActive: { color: colors.primaryText, fontWeight: '600' },
  features: { marginTop: 10, gap: 5 },
  feature: { color: colors.inkSecondary, fontSize: 13, lineHeight: 19 },
  featureHighlight: { color: colors.primaryText, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  success: { color: colors.primaryText, fontSize: 14, textAlign: 'center', fontWeight: '500' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  footer: { ...typography.caption, textAlign: 'center', marginTop: 4 },
});
