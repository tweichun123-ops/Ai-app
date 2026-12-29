import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppleButton } from '../components/AppleButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { MetricStrip } from '../components/MetricStrip';
import { outfitImages } from '../theme/assets';
import { applePress, colors, fonts, radius, rarityLabels, shadows, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';

type Props = NativeStackScreenProps<RootStackParamList, 'OutfitDetail'>;

export function OutfitDetailScreen({ navigation, route }: Props) {
  const { outfit } = route.params;
  const { api, profile, hearts, setHeartsBalance } = useAccount();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rarityKey = outfit.rarity.toLowerCase() as 'common' | 'rare' | 'ssr';
  const swatch = outfitImages[outfit.itemCode];
  const rarityText = rarityLabels[rarityKey] || outfit.rarity;
  const stateLabel = outfit.isWearing ? '当前穿戴' : outfit.isOwned ? '已拥有' : `${outfit.heartCost} 心动值`;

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
      <View style={s.heroWrap}>
        <View style={s.art}>
          <Character profile={profile!} outfit={outfit.itemCode} />
        </View>
        <View style={[s.floatingBar, { top: Math.max(16, insets.top + 6) }]}>
          <Pressable
            accessibilityLabel="返回衣橱"
            hitSlop={8}
            style={({ pressed }) => [s.frostedBack, pressed && applePress]}
            onPress={() => navigation.goBack()}
          >
            <Text style={s.frostedBackText}>‹</Text>
          </Pressable>
          <View style={s.frostedHearts}>
            <HeartPoints value={hearts} />
          </View>
        </View>
      </View>

      <View style={[s.sheet, { paddingBottom: Math.max(32, insets.bottom + 24) }]}>
        <View style={s.pillRow}>
          <View style={s.eyebrowPill}>
            <Text style={s.eyebrowText}>NEXIS · {rarityText}</Text>
          </View>
        </View>

        <Text style={s.title}>{outfit.name}</Text>

        <MetricStrip
          items={[
            { value: rarityText, label: '系列' },
            { value: '35mm 哑光', label: '工艺' },
            { value: stateLabel, label: '当前状态' },
          ]}
        />

        {!!swatch && (
          <View style={s.detailCard}>
            <View style={s.swatchWrap}>
              <Image source={swatch} resizeMode="cover" accessible={false} style={s.swatchImg} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.detailOverline}>单品细节</Text>
              <Text style={s.detailTitle}>{outfit.name}</Text>
              <Text style={s.detailMeta}>{rarityText} · {stateLabel}</Text>
            </View>
          </View>
        )}

        {!outfit.isOwned && (
          <Text style={s.note}>消耗 {outfit.heartCost} 心动值即可永久拥有，或开通会员免费解锁全部穿搭。</Text>
        )}
        {!!error && <Text style={s.error}>{error}</Text>}

        <View style={s.actions}>
          {outfit.isOwned ? (
            !outfit.isWearing ? (
              <AppleButton disabled={busy} variant="filled" size="lg" fullWidth onPress={wear} title={busy ? '保存中…' : '确认穿戴'} />
            ) : (
              <AppleButton variant="tinted" size="lg" fullWidth onPress={() => navigation.goBack()} title="返回衣橱" />
            )
          ) : (
            <>
              <AppleButton
                disabled={busy}
                variant="filled"
                size="lg"
                fullWidth
                onPress={unlockAndWear}
                title={busy ? '解锁中…' : `消耗 ${outfit.heartCost} 心动值解锁并穿戴`}
              />
              <AppleButton
                variant="tinted"
                size="lg"
                fullWidth
                disabled={busy}
                onPress={() => navigation.navigate('Subscription')}
                title="开通会员免费解锁全部穿搭"
              />
            </>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', flexGrow: 1 },
  heroWrap: { position: 'relative', width: '100%' },
  art: {
    width: '100%',
    aspectRatio: 0.78,
    maxHeight: 460,
    overflow: 'hidden',
    backgroundColor: colors.portraitBg,
  },
  floatingBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  frostedBack: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  frostedBackText: { color: colors.ink, fontSize: 24, lineHeight: 26, marginTop: -2, fontWeight: '400' },
  frostedHearts: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: radius.pill,
    padding: 2,
    ...shadows.soft,
  },
  sheet: {
    flex: 1,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    marginTop: -28,
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 16,
    ...shadows.sheet,
  },
  pillRow: { flexDirection: 'row' },
  eyebrowPill: { backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  eyebrowText: { color: colors.primaryText, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 },
  title: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 32, fontWeight: '600', color: colors.ink },
  detailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 12,
  },
  swatchWrap: { width: 58, height: 74, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  swatchImg: { width: '100%', height: '100%' },
  detailOverline: { ...typography.overline, color: colors.inkMuted },
  detailTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  detailMeta: { ...typography.caption },
  note: { ...typography.bodyMuted, fontSize: 13.5, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 13.5, lineHeight: 20 },
  actions: { gap: 10, marginTop: 4 },
});
