import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { errorText, Outfit } from '../services/api';
import { useAccount } from '../services/session';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Wardrobe'>;

export function WardrobeScreen({ navigation }: Props) {
  const { api, profile, signOut } = useAccount();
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
    api.items().then(({ items }) => {
      if (!active) return;
      setItems(items);
      setSelected(items.find(item => item.isWearing));
      if (!items.length) setError('暂时没有可用的服装');
    }).catch(e => {
      if (active) setError(errorText(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [api, reload]));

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

  return (
    <ScrollView style={{ backgroundColor: '#171425' }} contentContainerStyle={s.page}>
      <View style={s.bar}>
        <Pressable onPress={() => navigation.goBack()}><Text style={s.link}>← 聊天</Text></Pressable>
        <Pressable disabled={busy} onPress={() => navigation.navigate('EditCompanion')}><Text style={s.link}>调整搭档</Text></Pressable>
        <Pressable disabled={busy} onPress={() => choose()}><Text style={s.link}>退出登录</Text></Pressable>
      </View>
      <Text style={s.title}>{profile!.nickname}，今天穿哪套？</Text>
      <Text style={s.note}>点选试穿，确认才更换。演示不扣费。</Text>
      <View style={s.split}>
        <View style={{ flex: 4, gap: 12 }}>
          {items.map(item => (
            <Pressable key={item.itemCode} disabled={busy} onPress={() => choose(item)}
              style={[s.item, selected?.itemCode === item.itemCode && s.active]}>
              <Text style={s.meta}>{item.rarity.toUpperCase()}{item.isWearing ? '  ·  已穿戴' : ''}</Text>
              <Text style={s.name}>{item.name}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flex: 5, gap: 14 }}>
          <View style={s.art}><Character profile={profile!} outfit={reset ? null : selected?.itemCode} /></View>
          <Text style={s.name}>{busy ? '加载中…' : reset ? '初始造型' : selected?.name || '请选择左侧服装'}</Text>
          {selected && !reset && <GradientButton disabled={busy} title={selected.isWearing ? '查看穿搭' : '试穿详情'}
            onPress={() => navigation.navigate('OutfitDetail', { outfit: selected })} />}
          {items.some(item => item.isWearing) && <Pressable disabled={busy} onPress={restore}>
            <Text style={s.link}>{reset ? '确认恢复初始造型' : '预览初始造型'}</Text>
          </Pressable>}
        </View>
      </View>
      {!!error && <Pressable disabled={busy} onPress={() => setReload(v => v + 1)}>
        <Text style={s.link}>{error} · 重新加载</Text>
      </Pressable>}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 780, alignSelf: 'center', paddingVertical: 58, paddingHorizontal: 18, gap: 14 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 16 },
  brand: { flex: 1, color: '#ffb6ad', fontWeight: '800', fontSize: 21 },
  title: { fontSize: 24, color: '#fff3eb', fontWeight: '700' },
  note: { fontSize: 14, color: '#cdc2d7', lineHeight: 22 },
  link: { color: '#ffb8bb', paddingVertical: 10 },
  split: { flexDirection: 'row', gap: 14, marginVertical: 12 },
  item: { paddingVertical: 12, paddingHorizontal: 9, gap: 7, backgroundColor: '#272339', borderWidth: 1, borderColor: '#38324a', borderRadius: 16 },
  active: { borderColor: '#ff9baf', backgroundColor: '#472c43' },
  meta: { fontSize: 11, fontWeight: '700', color: '#fbb7ae' },
  name: { fontSize: 15, color: '#fff4f1', fontWeight: '600' },
  art: { width: '100%', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: 20 },
});
