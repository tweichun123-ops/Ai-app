import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppleButton } from '../components/AppleButton';
import { Character } from '../components/Character';
import { HeartPoints } from '../components/HeartPoints';
import { MetricStrip } from '../components/MetricStrip';
import { DockTab, SculptedDock } from '../components/SculptedDock';
import { errorText, Outfit } from '../services/api';
import { useAccount } from '../services/session';
import { outfitImages } from '../theme/assets';
import { applePress, colors, fonts, plainPress, pressFeedback, radius, rarityLabels, shadows, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Wardrobe'>;
type Slide = { key: string; label: string; outfit: Outfit | null };

const categoryTabs = [
  { key: 'all', label: '全部' },
  { key: 'free', label: '免费' },
  { key: 'weekly_new', label: '本周上新' },
  { key: 'rare', label: '精选' },
];

const wardrobeDockTabs: DockTab[] = [
  { key: 'chat', label: '对话' },
  { key: 'wardrobe', label: '衣橱' },
  { key: 'edit', label: '调整' },
  { key: 'vip', label: '会员' },
];

export function WardrobeScreen({ navigation }: Props) {
  const { api, profile, hearts, isVip, setHeartsBalance, setVipActive } = useAccount();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState<Outfit[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [stageWidth, setStageWidth] = useState(Math.min(width - 36, 360));
  const scrollX = useRef(new Animated.Value(0)).current;
  const pagerRef = useRef<ScrollView>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout>>();

  const cardWidth = Math.max(240, Math.min(stageWidth, 360));
  const cardWidthRef = useRef(cardWidth);
  cardWidthRef.current = cardWidth;
  const hasWearing = useMemo(() => items.some(item => item.isWearing), [items]);
  const slides: Slide[] = useMemo(() => {
    const list: Slide[] = items.map(item => ({ key: item.itemCode, label: item.name, outfit: item }));
    if (hasWearing) list.push({ key: '__default__', label: '初始造型', outfit: null });
    return list;
  }, [items, hasWearing]);

  const activeSlide = slides[selectedIdx] ?? slides[0];
  const selected = activeSlide?.outfit ?? null;
  const reset = !!activeSlide && activeSlide.outfit === null;

  useFocusEffect(useCallback(() => {
    let active = true;
    setBusy(true);
    setError('');
    setItems([]);
    setSelectedIdx(0);
    scrollX.setValue(0);
    api.items(tab).then(({ items: rows, hearts: balance, isVip: vip }) => {
      if (!active) return;
      setItems(rows);
      setHeartsBalance(balance);
      setVipActive(vip);
      const initialIdx = Math.max(0, rows.findIndex(item => item.isWearing));
      const w = cardWidthRef.current;
      setSelectedIdx(initialIdx);
      scrollX.setValue(initialIdx * w);
      requestAnimationFrame(() => {
        pagerRef.current?.scrollTo({ x: initialIdx * w, animated: false });
      });
      if (!rows.length) setError('该分类暂无可用服装');
    }).catch(e => {
      if (active) setError(errorText(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [api, tab, reload, setHeartsBalance, setVipActive, scrollX]));

  useEffect(() => () => clearTimeout(settleTimer.current), []);

  const syncIndex = useCallback((idx: number, fromSwipe: boolean) => {
    const clamped = Math.max(0, Math.min(slides.length - 1, idx));
    const target = slides[clamped];
    if (!target) return;
    if (clamped !== selectedIdx) setSelectedIdx(clamped);
    if (!fromSwipe) {
      pagerRef.current?.scrollTo({ x: clamped * cardWidth, animated: true });
    }
    if (target.outfit) {
      setError('');
      api.preview(target.outfit.itemCode).catch(e => setError(errorText(e)));
    }
  }, [slides, selectedIdx, cardWidth, api]);

  function onScrollEnd(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const idx = Math.round(e.nativeEvent.contentOffset.x / cardWidth);
    syncIndex(idx, true);
  }

  function onScrollFallback(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      const idx = Math.round(x / cardWidth);
      if (idx !== selectedIdx && idx >= 0 && idx < slides.length) {
        syncIndex(idx, true);
      }
    }, 120);
  }

  async function restore() {
    if (busy) return;
    setBusy(true);
    setError('');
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

  function onDockNavigate(key: string) {
    if (key === 'chat') navigation.goBack();
    else if (key === 'edit') navigation.navigate('EditCompanion');
    else if (key === 'vip') navigation.navigate('Subscription');
  }

  const canPrev = selectedIdx > 0;
  const canNext = selectedIdx < slides.length - 1;

  return (
    <View style={s.root}>
      <ScrollView
        style={s.root}
        contentContainerStyle={[s.page, { paddingTop: Math.max(20, insets.top + 8), paddingBottom: Math.max(108, insets.bottom + 96) }]}
      >
        <View style={s.bar}>
          <Pressable
            accessibilityLabel="返回聊天"
            hitSlop={8}
            style={({ pressed }) => [s.circleBtn, pressed && applePress]}
            onPress={() => navigation.goBack()}
          >
            <Text style={s.circleBtnText}>‹</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.barKicker}>衣橱</Text>
            <Text style={s.barTitle} numberOfLines={1}>今天穿哪套？</Text>
          </View>
          <HeartPoints value={hearts} />
          <Pressable
            onPress={() => navigation.navigate('Subscription')}
            style={({ pressed }) => [s.vipPill, isVip && s.vipPillActive, pressed && applePress]}
          >
            <Text style={[s.vipText, isVip && s.vipTextActive]}>{isVip ? '已享会员' : '会员'}</Text>
          </Pressable>
        </View>

        <View style={s.tabsRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
            {categoryTabs.map(t => (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={({ pressed }) => [s.tab, tab === t.key && s.tabActive, pressed && applePress]}
              >
                <Text style={[s.tabText, tab === t.key && s.tabTextActive]}>{t.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <Pressable
            disabled={busy}
            hitSlop={6}
            style={({ pressed }) => pressed && !busy && plainPress}
            onPress={() => navigation.navigate('EditCompanion')}
          >
            <Text style={s.smallLink}>调整搭档</Text>
          </Pressable>
        </View>

        <View
          style={s.stageWrap}
          onLayout={e => {
            const w = e.nativeEvent.layout.width;
            if (Math.abs(w - stageWidth) > 1) setStageWidth(w);
          }}
        >
          <View style={[s.carouselShell, { width: cardWidth }]}>
            {slides.length > 0 ? (
              <Animated.ScrollView
                ref={pagerRef as any}
                horizontal
                pagingEnabled
                decelerationRate="fast"
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardWidth}
                snapToAlignment="center"
                scrollEventThrottle={16}
                onScroll={Animated.event(
                  [{ nativeEvent: { contentOffset: { x: scrollX } } }],
                  { useNativeDriver: false, listener: onScrollFallback },
                )}
                onMomentumScrollEnd={onScrollEnd}
                style={{ width: cardWidth }}
              >
                {slides.map((slide, i) => {
                  const inputRange = [(i - 1) * cardWidth, i * cardWidth, (i + 1) * cardWidth];
                  const scale = scrollX.interpolate({ inputRange, outputRange: [0.92, 1, 0.92], extrapolate: 'clamp' });
                  const opacity = scrollX.interpolate({ inputRange, outputRange: [0.68, 1, 0.68], extrapolate: 'clamp' });
                  return (
                    <View key={slide.key} style={{ width: cardWidth, alignItems: 'center' }}>
                      <Animated.View style={[s.art, { width: cardWidth, transform: [{ scale }], opacity }]}>
                        <Character profile={profile!} outfit={slide.outfit?.itemCode ?? null} />
                      </Animated.View>
                    </View>
                  );
                })}
              </Animated.ScrollView>
            ) : (
              <View style={[s.art, { width: cardWidth }]}>
                <Character profile={profile!} outfit={null} />
              </View>
            )}

            {slides.length > 1 && (
              <>
                <Pressable
                  accessibilityLabel="上一套穿搭"
                  disabled={!canPrev}
                  onPress={() => syncIndex(selectedIdx - 1, false)}
                  style={({ pressed }) => [
                    s.chevron,
                    s.chevronLeft,
                    !canPrev && s.chevronDisabled,
                    pressed && canPrev && applePress,
                  ]}
                >
                  <Text style={s.chevronText}>‹</Text>
                </Pressable>
                <Pressable
                  accessibilityLabel="下一套穿搭"
                  disabled={!canNext}
                  onPress={() => syncIndex(selectedIdx + 1, false)}
                  style={({ pressed }) => [
                    s.chevron,
                    s.chevronRight,
                    !canNext && s.chevronDisabled,
                    pressed && canNext && applePress,
                  ]}
                >
                  <Text style={s.chevronText}>›</Text>
                </Pressable>
              </>
            )}
          </View>

          {slides.length > 1 && (
            <View style={s.dotsRow}>
              <View style={s.dots}>
                {slides.map((slide, i) => {
                  const active = i === selectedIdx;
                  return (
                    <Pressable
                      key={slide.key}
                      accessibilityLabel={`切换到 ${slide.label}`}
                      onPress={() => syncIndex(i, false)}
                      style={[s.dot, active ? s.dotActive : s.dotIdle]}
                    />
                  );
                })}
              </View>
              <Text style={s.hint}>左右滑动切换试穿</Text>
            </View>
          )}
        </View>

        <View style={s.sheet}>
          <View style={s.sheetHeader}>
            <Text style={s.sheetTitle}>{busy && !slides.length ? '加载中…' : reset ? '初始造型' : selected?.name || '请选择服装'}</Text>
            {selected && (
              <View style={s.statusPill}>
                <Text style={s.statusPillText}>{rarityLabel(selected.rarity)} · {itemBadge(selected)}</Text>
              </View>
            )}
            {reset && (
              <View style={s.statusPill}>
                <Text style={s.statusPillText}>默认造型</Text>
              </View>
            )}
          </View>

          {selected && !reset ? (
            <>
              <MetricStrip
                items={[
                  { value: rarityLabel(selected.rarity), label: '系列' },
                  { value: '35mm 哑光', label: '质感' },
                  { value: itemBadge(selected), label: '状态' },
                ]}
              />
              <AppleButton
                disabled={busy}
                variant="filled"
                size="lg"
                fullWidth
                title={selected.isWearing ? '查看穿搭' : selected.isOwned ? '试穿详情' : `解锁并试穿（${selected.heartCost} 心动值）`}
                onPress={() => navigation.navigate('OutfitDetail', { outfit: selected })}
              />
            </>
          ) : reset ? (
            <>
              <Text style={s.resetNote}>恢复到搭档最初的默认造型，已解锁的服装仍会永久保留在衣橱中。</Text>
              <AppleButton
                disabled={busy}
                variant="filled"
                size="lg"
                fullWidth
                title={busy ? '保存中…' : '确认恢复初始'}
                onPress={restore}
              />
            </>
          ) : null}

          {items.length > 0 && (
            <View style={s.swatchSection}>
              <Text style={s.swatchHeading}>快速切换单品</Text>
              {items.length <= 4 && !hasWearing ? (
                <View style={s.swatchRowGrid}>
                  {items.map((item, idx) => {
                    const thumb = outfitImages[item.itemCode];
                    const active = idx === selectedIdx;
                    return (
                      <Pressable
                        key={item.itemCode}
                        accessibilityLabel={`试穿 ${item.name}`}
                        onPress={() => syncIndex(idx, false)}
                        style={({ pressed }) => [s.swatchItemGrid, pressed && pressFeedback]}
                      >
                        <View style={[s.swatchCircleGrid, active && s.swatchCircleActive]}>
                          {!!thumb && <Image source={thumb} resizeMode="cover" accessible={false} style={s.swatchImg} />}
                        </View>
                        <Text style={[s.swatchLabel, active && s.swatchLabelActive]} numberOfLines={2}>
                          {item.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.swatchRow}>
                  {items.map((item, idx) => {
                    const thumb = outfitImages[item.itemCode];
                    const active = idx === selectedIdx;
                    return (
                      <Pressable
                        key={item.itemCode}
                        accessibilityLabel={`试穿 ${item.name}`}
                        onPress={() => syncIndex(idx, false)}
                        style={({ pressed }) => [s.swatchItem, pressed && pressFeedback]}
                      >
                        <View style={[s.swatchCircle, active && s.swatchCircleActive]}>
                          {!!thumb && <Image source={thumb} resizeMode="cover" accessible={false} style={s.swatchImg} />}
                        </View>
                        <Text style={[s.swatchLabel, active && s.swatchLabelActive]} numberOfLines={2}>
                          {item.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {hasWearing && (
                    <Pressable
                      accessibilityLabel="预览初始造型"
                      onPress={() => syncIndex(items.length, false)}
                      style={({ pressed }) => [s.swatchItem, pressed && pressFeedback]}
                    >
                      <View style={[s.swatchCircle, s.swatchReset, reset && s.swatchCircleActive]}>
                        <Text style={s.swatchResetText}>初始</Text>
                      </View>
                      <Text style={[s.swatchLabel, reset && s.swatchLabelActive]} numberOfLines={1}>
                        初始造型
                      </Text>
                    </Pressable>
                  )}
                </ScrollView>
              )}
            </View>
          )}

          {!!error && (
            <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={() => setReload(v => v + 1)}>
              <Text style={s.errorText}>{error} · 重新加载</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <SculptedDock active="wardrobe" tabs={wardrobeDockTabs} onNavigate={onDockNavigate} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 18, gap: 12 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  circleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  circleBtnText: { fontSize: 22, lineHeight: 24, color: colors.ink, marginTop: -2, fontWeight: '400' },
  barKicker: { ...typography.overline, color: colors.primaryText, fontSize: 10 },
  barTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '600', color: colors.ink },
  vipPill: { backgroundColor: colors.fillGray, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  vipPillActive: { backgroundColor: colors.fillTinted },
  vipText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  vipTextActive: { color: colors.primaryText },
  tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabs: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  tab: { paddingHorizontal: 15, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  tabActive: { backgroundColor: colors.appleDark },
  tabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', letterSpacing: -0.1 },
  tabTextActive: { color: colors.inkInverse },
  smallLink: { color: colors.inkMuted, fontSize: 12.5, fontWeight: '500' },
  stageWrap: { alignItems: 'center', gap: 8, marginTop: 0 },
  carouselShell: { position: 'relative', alignSelf: 'center' },
  art: {
    aspectRatio: 0.96,
    overflow: 'hidden',
    borderRadius: 26,
    backgroundColor: colors.portraitBg,
    ...shadows.card,
  },
  chevron: {
    position: 'absolute',
    top: '44%',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  chevronLeft: { left: 10 },
  chevronRight: { right: 10 },
  chevronDisabled: { opacity: 0.3 },
  chevronText: { fontSize: 22, lineHeight: 24, color: colors.ink, marginTop: -2 },
  dotsRow: { alignItems: 'center', gap: 4, paddingBottom: 18 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { height: 6, borderRadius: 3 },
  dotActive: { width: 20, backgroundColor: colors.primary },
  dotIdle: { width: 6, backgroundColor: colors.borderStrong },
  hint: { fontSize: 11.5, color: colors.inkMuted },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.sheet,
    marginTop: -14,
    padding: 18,
    gap: 12,
    ...shadows.sheet,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 21, fontWeight: '600', color: colors.ink, flex: 1 },
  statusPill: { backgroundColor: colors.primarySoft, paddingHorizontal: 11, paddingVertical: 5, borderRadius: radius.pill },
  statusPillText: { color: colors.primaryText, fontSize: 11.5, fontWeight: '600' },
  resetNote: { ...typography.bodyMuted, fontSize: 13.5, lineHeight: 21 },
  swatchSection: { gap: 10, paddingTop: 2 },
  swatchHeading: { fontSize: 12, fontWeight: '600', color: colors.inkMuted, letterSpacing: 0.3 },
  swatchRowGrid: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  swatchItemGrid: { flex: 1, alignItems: 'center', gap: 6 },
  swatchCircleGrid: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchRow: { gap: 6, paddingVertical: 2 },
  swatchItem: { width: 72, alignItems: 'center', gap: 6 },
  swatchCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchCircleActive: { borderColor: colors.primary },
  swatchImg: { width: '100%', height: '100%' },
  swatchReset: { alignItems: 'center', justifyContent: 'center' },
  swatchResetText: { fontSize: 12, fontWeight: '600', color: colors.inkSecondary },
  swatchLabel: { fontSize: 10.5, lineHeight: 14, color: colors.inkSecondary, textAlign: 'center', width: '100%' },
  swatchLabelActive: { color: colors.primaryText, fontWeight: '600' },
  errorText: { color: colors.danger, paddingVertical: 4, fontWeight: '500', fontSize: 13 },
});
