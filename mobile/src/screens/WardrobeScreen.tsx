import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { errorText, Outfit } from '../services/api';
import { useAccount } from '../services/session';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Wardrobe'>;
const categoryTabs = [
  { key: 'all', label: '全部' },
  { key: 'free', label: '免费' },
  { key: 'weekly_new', label: '本周上新' },
  { key: 'rare', label: '稀有' },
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
    if (item.isOwned) return item.isFree ? '免费 · 已拥有' : isVip ? 'VIP 免费' : '已拥有';
    return `♥ ${item.heartCost} 解锁`;
  }

  return (
    <ScrollView style={{ backgroundColor: '#171425' }} contentContainerStyle={s.page}>
      <View style={s.bar}>
        <Pressable onPress={() => navigation.goBack()}><Text style={s.link}>← 聊天</Text></Pressable>
        <View style={{ flex: 1 }} />
        <HeartPoints value={hearts} />
        <Pressable onPress={() => navigation.navigate('Subscription')} style={s.vipPill}>
          <Text style={s.vipText}>{isVip ? 'VIP 已开通' : 'VIP 权益'}</Text>
        </Pressable>
      </View>

      <View style={s.subBar}>
        <Pressable disabled={busy} onPress={() => navigation.navigate('EditCompanion')}><Text style={s.smallLink}>调整搭档</Text></Pressable>
        <Pressable disabled={busy} onPress={() => choose()}><Text style={s.smallLink}>退出登录</Text></Pressable>
      </View>

      <Text style={s.title}>{profile!.nickname}，今天穿哪套？</Text>
      <Text style={s.note}>点选试穿。付费穿搭可用心动值解锁，或开通 VIP 免费穿戴。</Text>

      <View style={s.tabs}>
        {categoryTabs.map(t => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={[s.tab, tab === t.key && s.tabActive]}>
            <Text style={[s.tabText, tab === t.key && s.tabTextActive]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.split}>
        <View style={{ flex: 4, gap: 12 }}>
          {items.map(item => (
            <Pressable key={item.itemCode} disabled={busy} onPress={() => choose(item)}
              style={[s.item, selected?.itemCode === item.itemCode && s.active]}>
              <Text style={s.meta}>{item.rarity.toUpperCase()}  ·  {itemBadge(item)}</Text>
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
              title={selected.isWearing ? '查看穿搭' : selected.isOwned ? '试穿详情' : `解锁并试穿（♥ ${selected.heartCost}）`}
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
          <Text style={s.link}>{error} · 重新加载</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 780, alignSelf: 'center', paddingVertical: 50, paddingHorizontal: 18, gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  subBar: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18 },
  vipPill: { backgroundColor: '#5c2d4a', borderWidth: 1, borderColor: '#ff9baf', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  vipText: { color: '#ffd9dc', fontSize: 12, fontWeight: '700' },
  title: { fontSize: 24, color: '#fff3eb', fontWeight: '700' },
  note: { fontSize: 14, color: '#cdc2d7', lineHeight: 22 },
  link: { color: '#ffb8bb', paddingVertical: 8, fontWeight: '600' },
  smallLink: { color: '#d0c2dc', fontSize: 13 },
  tabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  tab: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: '#272339' },
  tabActive: { backgroundColor: '#ffb2b7' },
  tabText: { color: '#dfd2e9', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#35142b' },
  split: { flexDirection: 'row', gap: 14, marginVertical: 10 },
  item: { paddingVertical: 12, paddingHorizontal: 10, gap: 6, backgroundColor: '#272339', borderWidth: 1, borderColor: '#38324a', borderRadius: 16 },
  active: { borderColor: '#ff9baf', backgroundColor: '#472c43' },
  meta: { fontSize: 11, fontWeight: '700', color: '#fbb7ae' },
  name: { fontSize: 15, color: '#fff4f1', fontWeight: '600' },
  art: { width: '100%', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: 20 },
});
