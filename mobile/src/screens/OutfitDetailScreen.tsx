import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { colors, pressFeedback, radius, rarityLabels, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';

type Props = NativeStackScreenProps<RootStackParamList, 'OutfitDetail'>;

export function OutfitDetailScreen({ navigation, route }: Props) {
  const { outfit } = route.params;
  const { api, profile, hearts, setHeartsBalance } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rarityKey = outfit.rarity.toLowerCase() as 'common' | 'rare' | 'ssr';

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

  async function unlockAndWear() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const unlocked = await api.unlockOutfit(outfit.itemCode);
      setHeartsBalance(unlocked.hearts);
      await api.wear(outfit.itemCode);
      if (navigation.isFocused()) navigation.goBack();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={s.root} contentContainerStyle={s.page}>
      <View style={s.topRow}>
        <Pressable hitSlop={8} style={({ pressed }) => pressed && pressFeedback} onPress={() => navigation.goBack()}>
          <Text style={s.back}>← 衣橱</Text>
        </Pressable>
        <HeartPoints value={hearts} />
      </View>
      <Text style={s.meta}>NEXIS · {rarityLabels[rarityKey] || outfit.rarity}</Text>
      <View style={s.art}><Character profile={profile!} outfit={outfit.itemCode} /></View>
      <Text style={s.title}>{outfit.name}</Text>
      {!outfit.isOwned && (
        <Text style={s.note}>消耗 {outfit.heartCost} 心动值即可永久拥有，或开通会员免费解锁全部穿搭。</Text>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
      {outfit.isOwned ? (
        !outfit.isWearing && <GradientButton disabled={busy} onPress={wear} title={busy ? '保存中…' : '确认穿戴'} />
      ) : (
        <>
          <GradientButton
            disabled={busy}
            onPress={unlockAndWear}
            title={busy ? '解锁中…' : `消耗 ${outfit.heartCost} 心动值解锁并穿戴`}
          />
          <GradientButton
            variant="secondary"
            disabled={busy}
            onPress={() => navigation.navigate('Subscription')}
            title="开通会员免费解锁全部穿搭"
          />
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { alignSelf: 'center', maxWidth: 420, width: '100%', paddingVertical: 44, paddingHorizontal: 24, gap: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { color: colors.primaryText, fontSize: 14, fontWeight: '500', paddingVertical: 4 },
  meta: { ...typography.overline },
  title: { ...typography.display },
  note: { ...typography.bodyMuted, fontSize: 14, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  art: { width: '100%', aspectRatio: 240 / 312, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
});
