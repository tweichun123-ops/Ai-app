import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Card } from '../components/Card';
import { GradientButton } from '../components/GradientButton';
import { HeartPoints } from '../components/HeartPoints';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';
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
      setNotice(billingCycle === 'trial' ? '已开启 7 天免费试用，全衣橱穿搭已解锁！' : 'VIP 权益已生效，额外获赠 200 心动值！');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const sub = payload?.subscription;
  const anchored = payload?.vipValueAnchor === 'treatment';

  return (
    <LinearGradient colors={['#331e36', '#171425', '#100f1b']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.bar}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={8}>
            <Text style={s.link}>← 返回</Text>
          </Pressable>
          <HeartPoints value={payload?.hearts ?? 0} />
        </View>

        <Text style={s.kicker}>N E X I S   ·   V I P 专享权益</Text>
        <Text style={s.title}>解锁更长久的陪伴与全部穿搭</Text>

        {sub?.active && (
          <View style={s.statusBanner}>
            <Text style={s.statusTitle}>当前已开通：{sub.planName || 'VIP 会员'}</Text>
            <Text style={s.statusNote}>
              {sub.expiresAt ? `有效期至 ${sub.expiresAt.slice(0, 10)}` : '永久有效 · 终身尊享'}
              {sub.allClosetIncluded ? ' · 全部衣橱已解锁' : ''}
            </Text>
          </View>
        )}

        {sub?.trialEligible && (
          <View style={s.trialCard}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.trialTitle}>深情守护 · 7 天免费试用</Text>
              <Text style={s.note}>立即免费体验全部衣橱穿搭、无限通话与多语种自由切换。</Text>
            </View>
            <GradientButton disabled={busy} title={busy ? '处理中…' : '免费试用 7 天'} onPress={() => submit('trial')} />
          </View>
        )}

        {payload?.plans.map(plan => {
          const active = selectedPlan === plan.planCode;
          const showYearly = plan.planCode === 'deep_guard' && !!plan.priceYearly;
          return (
            <Pressable key={plan.planCode} onPress={() => choosePlan(plan)}>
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
                  <Text style={s.anchor}>年付立省 ¥49 · 内含价值 ¥969 全衣橱限定穿搭</Text>
                )}
                {showYearly && (
                  <View style={s.cycleRow}>
                    <Pressable onPress={() => { setSelectedPlan('deep_guard'); setCycle('monthly'); }}
                      style={[s.cyclePill, active && cycle === 'monthly' && s.cycleActive]}>
                      <Text style={s.cycleText}>按月 ¥129</Text>
                    </Pressable>
                    <Pressable onPress={() => { setSelectedPlan('deep_guard'); setCycle('yearly'); }}
                      style={[s.cyclePill, active && cycle === 'yearly' && s.cycleActive]}>
                      <Text style={s.cycleText}>按年 ¥1499</Text>
                    </Pressable>
                  </View>
                )}
                <View style={s.features}>
                  {plan.features.map(item => (
                    <Text key={item} style={s.feature}>✦  {item}</Text>
                  ))}
                  {plan.allClosetIncluded && (
                    <Text style={s.featureHighlight}>✦  全衣橱 SSR / 稀有穿搭免费穿戴</Text>
                  )}
                </View>
              </Card>
            </Pressable>
          );
        })}

        {!!notice && <Text accessibilityLiveRegion="polite" style={s.success}>{notice}</Text>}
        {!!error && <Text accessibilityLiveRegion="polite" style={s.error}>{error}</Text>}

        <GradientButton
          disabled={busy || !payload}
          title={busy ? '请稍候…' : (payload?.cta || '立即开启心动时刻')}
          onPress={() => submit(selectedPlan === 'eternal_vow' ? 'lifetime' : cycle)}
        />
        <Text style={s.footer}>人民币计价 · 演示环境不发起真实扣款 · 开通即赠 200 心动值</Text>
      </ScrollView>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingTop: 48, paddingBottom: 42, paddingHorizontal: 18, gap: 14 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: '#ffb8bb', fontSize: 15, fontWeight: '600', paddingVertical: 6 },
  kicker: { color: '#ffc3b5', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#fff3eb', fontSize: 25, fontWeight: '700', lineHeight: 33 },
  note: { color: '#d7cae3', fontSize: 13, lineHeight: 20 },
  statusBanner: { padding: 14, borderRadius: 16, backgroundColor: '#213a38', borderWidth: 1, borderColor: '#7ed5c2', gap: 4 },
  statusTitle: { color: '#a6e7cd', fontWeight: '700', fontSize: 15 },
  statusNote: { color: '#d9f4ec', fontSize: 13 },
  trialCard: { padding: 16, borderRadius: 18, backgroundColor: '#48283e', borderWidth: 1, borderColor: '#ff9baf', gap: 12 },
  trialTitle: { color: '#fff3eb', fontSize: 17, fontWeight: '700' },
  planTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { color: '#fff', fontSize: 18, fontWeight: '700' },
  badge: { color: '#35142b', backgroundColor: '#ffc3b6', fontSize: 11, fontWeight: '700', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 },
  price: { color: '#FFD7E9', fontSize: 26, fontWeight: '800' },
  period: { color: '#d0c0ff', fontSize: 13 },
  anchor: { color: '#9ee8d3', fontSize: 12, fontWeight: '600', marginTop: 4 },
  cycleRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cyclePill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: '#2a223b', borderWidth: 1, borderColor: '#ffffff24' },
  cycleActive: { backgroundColor: '#69344f', borderColor: '#ff9baf' },
  cycleText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  features: { marginTop: 10, gap: 5 },
  feature: { color: '#e6daf2', fontSize: 13, lineHeight: 19 },
  featureHighlight: { color: '#a6e7cd', fontSize: 13, fontWeight: '600', lineHeight: 19 },
  success: { color: '#a6e7cd', fontSize: 14, textAlign: 'center' },
  error: { color: '#ffadb9', fontSize: 14, textAlign: 'center' },
  footer: { color: '#AFA1CC', textAlign: 'center', fontSize: 12, marginTop: 4 },
});
