import React, { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { errorText, Outfit } from '../services/api';
import { useAccount } from '../services/session';
import { outfitImages } from '../theme/assets';
import { applePress, colors, fonts, plainPress, pressFeedback, radius, rarityLabels, shadows, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Wardrobe'>;
const categoryTabs = [
  { key: 'all', label: '全部' },
  { key: 'free', label: '免费' },
  { key: 'weekly_new', label: '本周上新' },
  { key: 'rare', label: '精选' },
];

export function WardrobeScreen({ navigation }: Props) {
  const { api, profile, hearts, isVip, setHeartsBalance, setVipActive } = useAccount();
  const { width } = useWindowDimensions();
  const wide = width >= 640;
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

  async function choose(item: Outfit) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setReset(false);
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

  const previewSection = (
    <View style={wide ? s.previewCol : s.previewTop}>
      <View style={s.art}><Character profile={profile!} outfit={reset ? null : selected?.itemCode} /></View>
      <View style={s.previewMetaRow}>
        <Text style={s.previewName}>{busy ? '加载中…' : reset ? '初始造型' : selected?.name || '请选择服装'}</Text>
        {items.some(item => item.isWearing) && (
          <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={restore}>
            <Text style={s.smallAction}>{reset ? '确认恢复初始' : '预览初始'}</Text>
          </Pressable>
        )}
      </View>
      {selected && !reset && (
        <GradientButton
          disabled={busy}
          title={selected.isWearing ? '查看穿搭' : selected.isOwned ? '试穿详情' : `解锁并试穿（${selected.heartCost} 心动值）`}
          onPress={() => navigation.navigate('OutfitDetail', { outfit: selected })}
        />
      )}
    </View>
  );

  const listSection = (
    <View style={wide ? s.listCol : s.listGrid}>
      {items.map(item => {
        const thumb = outfitImages[item.itemCode];
        return (
          <Pressable key={item.itemCode} disabled={busy} onPress={() => choose(item)}
            style={({ pressed }) => [
              s.item,
              wide ? s.rowItem : s.gridItem,
              selected?.itemCode === item.itemCode && s.active,
              pressed && !busy && pressFeedback,
            ]}>
            {!!thumb && (
              <View style={wide ? s.thumbRowWrap : s.thumbGridWrap}>
                <Image source={thumb} resizeMode="cover" accessible={false} style={s.thumbImg} />
              </View>
            )}
            <View style={wide ? s.itemBodyRow : s.itemBodyGrid}>
              <Text style={s.meta}>{rarityLabel(item.rarity)} · {itemBadge(item)}</Text>
              <Text style={s.name}>{item.name}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      <View style={s.bar}>
        <Pressable hitSlop={6} style={({ pressed }) => pressed && plainPress} onPress={() => navigation.goBack()}>
          <Text style={s.link}>‹ 聊天</Text>
        </Pressable>
        <View style={{ flex: 1 }} />
        <HeartPoints value={hearts} />
        <Pressable onPress={() => navigation.navigate('Subscription')}
          style={({ pressed }) => [s.vipPill, isVip && s.vipPillActive, pressed && applePress]}>
          <Text style={[s.vipText, isVip && s.vipTextActive]}>{isVip ? '已享会员' : '会员权益'}</Text>
        </Pressable>
      </View>

      <View style={s.titleRow}>
        <Text style={s.title}>{profile!.nickname}，今天穿哪套？</Text>
        <Pressable disabled={busy} hitSlop={6} style={({ pressed }) => pressed && !busy && plainPress}
          onPress={() => navigation.navigate('EditCompanion')}>
          <Text style={s.smallLink}>调整搭档</Text>
        </Pressable>
      </View>
      <Text style={s.note}>点选试穿。部分穿搭可用心动值解锁，或开通会员免费穿戴。</Text>

      <View style={s.tabs}>
        {categoryTabs.map(t => (
          <Pressable key={t.key} onPress={() => setTab(t.key)}
            style={({ pressed }) => [s.tab, tab === t.key && s.tabActive, pressed && applePress]}>
            <Text style={[s.tabText, tab === t.key && s.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {wide ? (
        <View style={s.split}>
          {listSection}
          {previewSection}
        </View>
      ) : (
        <View style={s.stacked}>
          {previewSection}
          {listSection}
        </View>
      )}

      {!!error && (
        <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => setReload(v => v + 1)}>
          <Text style={s.errorText}>{error} · 重新加载</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 780, alignSelf: 'center', paddingVertical: 40, paddingHorizontal: 18, gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  vipPill: { backgroundColor: colors.fillGray, paddingHorizontal: 13, paddingVertical: 6, borderRadius: radius.pill },
  vipPillActive: { backgroundColor: colors.fillTinted },
  vipText: { color: colors.ink, fontSize: 12, fontWeight: '600', letterSpacing: -0.1 },
  vipTextActive: { color: colors.primaryText },
  title: { ...typography.display, flex: 1 },
  note: { ...typography.bodyMuted, fontSize: 13.5 },
  link: { color: colors.primaryText, paddingVertical: 6, fontWeight: '500' },
  errorText: { color: colors.danger, paddingVertical: 6, fontWeight: '500' },
  smallLink: { color: colors.inkMuted, fontSize: 13 },
  smallAction: { color: colors.primaryText, fontSize: 13, fontWeight: '500' },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.fillGray },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', letterSpacing: -0.1 },
  tabTextActive: { color: colors.inkInverse, fontWeight: '600' },
  split: { flexDirection: 'row', gap: 16, marginVertical: 8 },
  stacked: { gap: 16, marginVertical: 6 },
  listCol: { flex: 4, gap: 10 },
  previewCol: { flex: 5, gap: 14 },
  previewTop: { gap: 12 },
  previewMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  previewName: { fontFamily: fonts.serif, fontSize: 19, color: colors.ink, fontWeight: '600' },
  listGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  item: { padding: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, ...shadows.soft },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  gridItem: { width: '48.3%', gap: 9 },
  thumbRowWrap: { width: 56, height: 72, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  thumbGridWrap: { width: '100%', aspectRatio: 4 / 5, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  thumbImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  itemBodyRow: { flex: 1, gap: 4 },
  itemBodyGrid: { gap: 3, paddingHorizontal: 2, paddingBottom: 2 },
  active: { borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.surfaceAccent },
  meta: { ...typography.overline, letterSpacing: 0.3, fontSize: 11 },
  name: { fontSize: 14.5, color: colors.ink, fontWeight: '600' },
  art: { width: '100%', maxWidth: 320, alignSelf: 'center', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: radius.xl, backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
});
