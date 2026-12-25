import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { RootStackParamList } from '../types/navigation';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';

type Props = NativeStackScreenProps<RootStackParamList, 'OutfitDetail'>;

export function OutfitDetailScreen({ navigation, route }: Props) {
  const { outfit } = route.params;
  const { api, profile } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function wear() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.wear(outfit.itemCode);
      if (navigation.isFocused()) navigation.goBack();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: '#171425' }} contentContainerStyle={s.page}>
      <Text style={s.meta}>NEXIS   /   {outfit.rarity.toUpperCase()}</Text>
      <View style={s.art}><Character profile={profile!} outfit={outfit.itemCode} /></View>
      <Text style={s.title}>{outfit.name}</Text>
      {!!error && <Text style={s.meta}>{error}</Text>}
      {!outfit.isWearing && <GradientButton disabled={busy} onPress={wear} title={busy ? '保存中…' : '确认穿戴'} />}
      <GradientButton variant="secondary" disabled={busy} onPress={() => navigation.goBack()} title="返回衣橱" />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { alignSelf: 'center', maxWidth: 420, width: '100%', paddingVertical: 56, paddingHorizontal: 24, gap: 18 },
  meta: { color: '#ffb6ad', letterSpacing: 1.5, fontWeight: '700' },
  title: { color: '#fff3eb', fontSize: 25, fontWeight: '700' },
  art: { width: '100%', aspectRatio: 240 / 312, borderRadius: 24, overflow: 'hidden' },
});
