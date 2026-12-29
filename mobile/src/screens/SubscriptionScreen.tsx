import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SegmentedControl, AppleButton } from '../components/AppleButton';
import { HeartPoints } from '../components/HeartPoints';
import { MetricStrip } from '../components/MetricStrip';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';
import { vipBannerImage } from '../theme/assets';
import { applePress, colors, fonts, radius, shadows, typography } from '../theme/theme';
import { VipPlan, VipPlansPayload } from '../types/chat';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Subscription'>;
type Cycle = 'monthly' | 'yearly' | 'lifetime';

export function SubscriptionScreen({ navigation }: Props) {
  const { api, setHeartsBalance, setVipActive } = useAccount();
  const insets = useSafeAreaInsets();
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
      <View style={s.hero}>
        <Image source={vipBannerImage} resizeMode="cover" accessible={false} style={s.heroImg} />
        <View style={s.heroScrim} pointerEvents="none" />
        <View style={[s.floatingBar, { top: Math.max(14, insets.top + 8) }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回"
            onPress={() => navigation.goBack()}
            hitSlop={8}
            style={({ pressed }) => [s.backCircle, pressed && applePress]}
          >
            <Text style={s.backGlyph}>‹</Text>
          </Pressable>
          <View style={s.heartsPill}>
            <HeartPoints value={payload?.hearts ?? 0} />
          </View>
        </View>
      </View>

      <View style={[s.sheet, { paddingBottom: Math.max(42, insets.bottom + 28) }]}>
        <View style={s.sheetHead}>
          <View style={s.eyebrowPill}>
            <Text style={s.eyebrowText}>NEXIS 会员</Text>
          </View>
          <Text style={s.title}>会员方案与权益</Text>
        </View>

        <MetricStrip
          items={[
            { value: '全衣橱', label: '限定穿搭' },
            { value: '不限时', label: '语音通话' },
            { value: '+200', label: '开通赠心动' },
          ]}
        />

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
            <View style={{ gap: 4 }}>
              <Text style={s.trialTitle}>畅享会员 · 7 天免费体验</Text>
              <Text style={s.note}>免费体验全衣橱穿搭、无限通话与三语自由切换。</Text>
            </View>
            <AppleButton
              variant="filled"
              size="md"
              fullWidth
              disabled={busy}
              title={busy ? '处理中…' : '免费体验 7 天'}
              onPress={() => submit('trial')}
            />
          </View>
        )}

        {payload?.plans.map(plan => {
          const active = selectedPlan === plan.planCode;
          const isEternal = plan.planCode === 'eternal_vow';
          const showYearly = plan.planCode === 'deep_guard' && !!plan.priceYearly;
          return (
            <Pressable
              key={plan.planCode}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => choosePlan(plan)}
              style={({ pressed }) => [
                s.planCard,
                active && s.planCardSelected,
                active && isEternal && s.planCardEternal,
                pressed && applePress,
              ]}
            >
              <View style={s.planTop}>
                <Text style={s.planName}>{plan.name}</Text>
                {!!plan.badge && (
                  <Text style={[s.badge, isEternal && active && s.badgeEternal]}>{plan.badge}</Text>
                )}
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
                <SegmentedControl<'monthly' | 'yearly'>
                  style={s.cycleRow}
                  value={cycle === 'yearly' ? 'yearly' : 'monthly'}
                  onChange={next => {
                    setSelectedPlan('deep_guard');
                    setCycle(next);
                  }}
                  options={[
                    { value: 'monthly', label: '按月 ¥129' },
                    { value: 'yearly', label: '按年 ¥1499' },
                  ]}
                />
              )}
              <View style={s.features}>
                {plan.features.map(item => (
                  <Text key={item} style={s.feature}>·  {item}</Text>
                ))}
                {plan.allClosetIncluded && (
                  <Text style={s.featureHighlight}>·  全衣橱精选 / 限定穿搭免费穿戴</Text>
                )}
              </View>
            </Pressable>
          );
        })}

        {!!notice && <Text accessibilityLiveRegion="polite" style={s.success}>{notice}</Text>}
        {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}

        <AppleButton
          variant={selectedPlan === 'eternal_vow' ? 'premium' : 'filled'}
          size="lg"
          fullWidth
          disabled={busy || !payload}
          title={busy ? '请稍候…' : (payload?.cta || '确认开通会员')}
          onPress={() => submit(selectedPlan === 'eternal_vow' ? 'lifetime' : cycle)}
        />
        <Text style={s.footer}>人民币计价 · 演示环境不发起真实扣款 · 开通即赠 200 心动值</Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1 },
  hero: { position: 'relative', width: '100%', aspectRatio: 1.85, maxHeight: 240, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  heroImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  heroScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(28, 25, 27, 0.14)' },
  floatingBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  backGlyph: { fontSize: 24, lineHeight: 26, color: colors.ink, marginTop: -2, fontWeight: '400' },
  heartsPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    ...shadows.soft,
  },
  sheet: {
    flex: 1,
    marginTop: -26,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: colors.surface,
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 14,
    ...shadows.sheet,
  },
  sheetHead: { gap: 8, alignItems: 'flex-start' },
  eyebrowPill: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  eyebrowText: { ...typography.overline, color: colors.primaryText, fontSize: 10.5 },
  title: { ...typography.display },
  note: { ...typography.bodyMuted },
  statusBanner: { padding: 14, borderRadius: radius.xl, backgroundColor: colors.surfaceAccent, gap: 4 },
  statusTitle: { color: colors.primaryText, fontWeight: '600', fontSize: 15 },
  statusNote: { color: colors.inkSecondary, fontSize: 13 },
  trialCard: { padding: 16, borderRadius: radius.xl, backgroundColor: colors.surfaceWarm, gap: 12 },
  trialTitle: { fontFamily: fonts.serif, color: colors.ink, fontSize: 17, fontWeight: '600' },
  planCard: {
    padding: 18,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  planCardSelected: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    ...shadows.card,
  },
  planCardEternal: {
    borderColor: colors.appleDark,
  },
  planTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { fontFamily: fonts.serif, color: colors.ink, fontSize: 18, fontWeight: '600' },
  badge: { color: colors.primaryText, backgroundColor: colors.surfaceAccent, fontSize: 11, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  badgeEternal: { color: colors.inkInverse, backgroundColor: colors.appleDark },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  price: { fontFamily: fonts.serif, color: colors.ink, fontSize: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  period: { color: colors.inkMuted, fontSize: 13 },
  anchor: { color: colors.accentText, fontSize: 12, fontWeight: '600', marginTop: 4 },
  cycleRow: { marginTop: 10 },
  features: { marginTop: 10, gap: 5 },
  feature: { color: colors.inkSecondary, fontSize: 13, lineHeight: 19 },
  featureHighlight: { color: colors.primaryText, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  success: { color: colors.primaryText, fontSize: 14, textAlign: 'center', fontWeight: '500' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  footer: { ...typography.caption, textAlign: 'center', marginTop: 4 },
});
