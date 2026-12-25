import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { errorText, Outfit } from '../services/api';
import { useAccount } from '../services/session';
import { colors, radius, rarityLabels, shadows } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Wardrobe'>;
const categoryTabs = [
  { key: 'all', label: '全部' },
  { key: 'free', label: '免费' },
  { key: 'weekly_new', label: '本周上新' },
  { key: 'rare', label: '精选' },
];

export function WardrobeScreen({ navigation }: Props) {
  const { api, profile, hearts, isVip, setHeartsBalance, setVipActive, signOut } = useAccount();
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState<Outfit[]>([]);
  const [selected, setSelected] = useState<Outfit>();
  const [busy, setBusy] = useState(true);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    setBusy(true);
    setError('');
    setReset(false);
    setItems([]);
    setSelected(undefined);
    api.items(tab).then(({ items: rows, hearts: balance, isVip: vip }) => {
      if (!active) return;
      setItems(rows);
      setHeartsBalance(balance);
      setVipActive(vip);
      setSelected(rows.find(item => item.isWearing) || rows[0]);
      if (!rows.length) setError('该分类暂无可用服装');
    }).catch(e => {
      if (active) setError(errorText(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [api, tab, reload, setHeartsBalance, setVipActive]));

  async function choose(item?: Outfit) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setReset(false);
      if (!item) return await signOut();
      const preview = await api.preview(item.itemCode);
      setSelected(items.find(row => row.itemCode === preview.itemCode));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function restore() {
    if (!reset) { setReset(true); return; }
    setBusy(true);
    try {
      await api.wear(null);
      setReload(v => v + 1);
    } catch (e) {
      setBusy(false);
      setError(errorText(e));
    }
  }

  function itemBadge(item: Outfit) {
    if (item.isWearing) return '已穿戴';
    if (item.isOwned) return item.isFree ? '免费' : isVip ? '会员免费' : '已拥有';
    return `${item.heartCost} 心动值`;
  }

  function rarityLabel(raw: Outfit['rarity']) {
    const key = raw.toLowerCase() as 'common' | 'rare' | 'ssr';
    return rarityLabels[key] || raw;
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      <View style={s.bar}>
        <Pressable onPress={() => navigation.goBack()}><Text style={s.link}>← 聊天</Text></Pressable>
        <View style={{ flex: 1 }} />
        <HeartPoints value={hearts} />
        <Pressable onPress={() => navigation.navigate('Subscription')} style={[s.vipPill, isVip && s.vipPillActive]}>
          <Text style={[s.vipText, isVip && s.vipTextActive]}>{isVip ? '会员已开通' : '会员权益'}</Text>
        </Pressable>
      </View>

      <View style={s.subBar}>
        <Pressable disabled={busy} onPress={() => navigation.navigate('EditCompanion')}><Text style={s.smallLink}>调整搭档</Text></Pressable>
        <Pressable disabled={busy} onPress={() => choose()}><Text style={s.smallLink}>退出登录</Text></Pressable>
      </View>

      <Text style={s.title}>{profile!.nickname}，今天穿哪套？</Text>
      <Text style={s.note}>点选试穿。部分穿搭可用心动值解锁，或开通会员免费穿戴。</Text>

      <View style={s.tabs}>
        {categoryTabs.map(t => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={[s.tab, tab === t.key && s.tabActive]}>
            <Text style={[s.tabText, tab === t.key && s.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.split}>
        <View style={{ flex: 4, gap: 10 }}>
          {items.map(item => (
            <Pressable key={item.itemCode} disabled={busy} onPress={() => choose(item)}
              style={[s.item, selected?.itemCode === item.itemCode && s.active]}>
              <Text style={s.meta}>{rarityLabel(item.rarity)} · {itemBadge(item)}</Text>
              <Text style={s.name}>{item.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 5, gap: 14 }}>
          <View style={s.art}><Character profile={profile!} outfit={reset ? null : selected?.itemCode} /></View>
          <Text style={s.name}>{busy ? '加载中…' : reset ? '初始造型' : selected?.name || '请选择左侧服装'}</Text>
          {selected && !reset && (
            <GradientButton
              disabled={busy}
              title={selected.isWearing ? '查看穿搭' : selected.isOwned ? '试穿详情' : `解锁并试穿（${selected.heartCost} 心动值）`}
              onPress={() => navigation.navigate('OutfitDetail', { outfit: selected })}
            />
          )}
          {items.some(item => item.isWearing) && (
            <Pressable disabled={busy} onPress={restore}>
              <Text style={s.link}>{reset ? '确认恢复初始造型' : '预览初始造型'}</Text>
            </Pressable>
          )}
        </View>
      </View>
      {!!error && (
        <Pressable disabled={busy} onPress={() => setReload(v => v + 1)}>
          <Text style={s.errorText}>{error} · 重新加载</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 780, alignSelf: 'center', paddingVertical: 44, paddingHorizontal: 18, gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  subBar: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18 },
  vipPill: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  vipPillActive: { backgroundColor: colors.surfaceAccent, borderColor: colors.primary },
  vipText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '600' },
  vipTextActive: { color: colors.primaryText },
  title: { fontSize: 23, color: colors.ink, fontWeight: '700' },
  note: { fontSize: 14, color: colors.inkSecondary, lineHeight: 21 },
  link: { color: colors.primaryText, paddingVertical: 6, fontWeight: '500' },
  errorText: { color: colors.danger, paddingVertical: 6, fontWeight: '500' },
  smallLink: { color: colors.inkMuted, fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500' },
  tabTextActive: { color: colors.inkInverse, fontWeight: '600' },
  split: { flexDirection: 'row', gap: 14, marginVertical: 8 },
  item: { paddingVertical: 12, paddingHorizontal: 12, gap: 5, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, ...shadows.soft },
  active: { borderWidth: 1.5, borderColor: colors.primary, backgroundColor: colors.surfaceAccent },
  meta: { fontSize: 11, fontWeight: '600', color: colors.accentText },
  name: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  art: { width: '100%', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
});
