import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppleButton } from './AppleButton';
import { MetricStrip } from './MetricStrip';
import { errorText } from '../services/api';
import { useAccount } from '../services/session';
import { applePress, colors, fonts, plainPress, radius, shadows, typography } from '../theme/theme';
import type { CommunityEcho, Growth, StoryAction } from '../types/chat';

const langFilterOptions = [
  { key: 'all', label: '全部' },
  { key: 'en-US', label: 'EN' },
  { key: 'ja-JP', label: 'JA' },
  { key: 'ko-KR', label: 'KO' },
] as const;

const langShort: Record<CommunityEcho['lang'], string> = {
  'en-US': 'EN',
  'ja-JP': 'JA',
  'ko-KR': 'KO',
};

export function MutualLink({ growth, open }: { growth: Growth; open: () => void }) {
  const mutual = growth.mutual;
  if (!mutual) return null;
  const done = mutual.activeRitual.doneToday;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={({ pressed }) => [s.summaryCard, pressed && applePress]}
    >
      <View style={s.flex}>
        <Text style={s.eyebrow}>双向养成 · {mutual.companionShift.climate} ›</Text>
        <Text style={s.bodyMuted} numberOfLines={1}>
          {mutual.activeRitual.title} · 第 {mutual.activeRitual.cycle} 轮（{mutual.activeRitual.progress}/{mutual.activeRitual.target}）
        </Text>
      </View>
      <View style={[s.statusPill, !done && s.statusPillActive]}>
        <Text style={[s.statusText, !done && s.statusTextActive]}>
          {done ? '今日已回声' : '今日待打卡'}
        </Text>
      </View>
    </Pressable>
  );
}

export function MutualBondPanel({
  growth,
  busy,
  act,
  playing,
  speak,
}: {
  growth: Growth;
  busy: boolean;
  act: (action: StoryAction) => void;
  playing: boolean;
  speak: (text: string, lang?: 'en-US' | 'ja-JP' | 'ko-KR') => void;
}) {
  const { api } = useAccount();
  const mutual = growth.mutual;
  const [note, setNote] = useState('');
  const [share, setShare] = useState(false);
  const [focusDraft, setFocusDraft] = useState(mutual?.activeRitual.focus || '');
  const [editingFocus, setEditingFocus] = useState(false);
  const [langFilter, setLangFilter] = useState<'all' | 'en-US' | 'ja-JP' | 'ko-KR'>('all');
  const [echoes, setEchoes] = useState<CommunityEcho[]>([]);
  const [echoError, setEchoError] = useState('');
  const [echoBusy, setEchoBusy] = useState('');
  const [resonatedCountLocal, setResonatedCountLocal] = useState<number | null>(null);

  useEffect(() => {
    setFocusDraft(mutual?.activeRitual.focus || '');
  }, [mutual?.activeRitual.focus, mutual?.activeRitual.key]);

  const loadEchoes = useCallback(async (filter: string) => {
    setEchoError('');
    try {
      const res = await api.mutualEchoes(filter);
      setEchoes(res.echoes);
    } catch (e) {
      setEchoError(errorText(e));
    }
  }, [api]);

  useEffect(() => {
    void loadEchoes(langFilter);
  }, [loadEchoes, langFilter, mutual?.totalCheckins]);

  if (!mutual) {
    return <Text style={s.bodyMuted}>正在同步双向成长档案…</Text>;
  }

  const active = mutual.activeRitual;
  const lastEcho = active.lastEcho;

  function submitCheckin() {
    const trimmed = note.trim();
    if (trimmed.length < 2 || busy) return;
    act({ action: 'mutual_checkin', day: growth.day, note: trimmed, shareToSquare: share });
    setNote('');
  }

  function submitFocus() {
    if (busy) return;
    act({ action: 'mutual_pledge', ritualKey: active.key, focus: focusDraft.trim() });
    setEditingFocus(false);
  }

  async function resonate(echo: CommunityEcho) {
    if (echo.resonatedByMe || echoBusy === echo.echoId) return;
    setEchoBusy(echo.echoId);
    setEchoError('');
    try {
      const res = await api.resonateEcho(echo.echoId);
      setEchoes(prev =>
        prev.map(item =>
          item.echoId === echo.echoId
            ? { ...item, resonates: res.resonates, resonatedByMe: true }
            : item,
        ),
      );
      if (res.added) {
        setResonatedCountLocal(c => (c ?? mutual!.resonancesGiven) + 1);
      }
    } catch (e) {
      setEchoError(errorText(e));
    } finally {
      setEchoBusy('');
    }
  }

  const displayedResonance =
    mutual.userGrowth.resonance +
    Math.max(0, (resonatedCountLocal ?? mutual.resonancesGiven) - mutual.resonancesGiven) * 3;

  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <View style={s.rowBetween}>
          <Text style={s.heading}>双向成长档案</Text>
          <View style={s.climatePill}>
            <Text style={s.climateText}>
              {mutual.companionShift.climate} · 第 {mutual.companionShift.cycle} 轮 · {mutual.season}
            </Text>
          </View>
        </View>
        <MetricStrip
          items={[
            { value: mutual.userGrowth.expression, label: '表达力' },
            { value: mutual.userGrowth.consistency, label: '陪伴节奏' },
            { value: displayedResonance, label: '共鸣度' },
          ]}
        />
        <Text style={s.mirrorNote}>{mutual.companionShift.mirrorNote}</Text>
        <Text style={s.caption}>
          累计回声 {mutual.totalCheckins} 次 · 已完成 {mutual.completedCycles} 轮共同约定 · 送出共鸣 {resonatedCountLocal ?? mutual.resonancesGiven} 次
        </Text>
      </View>

      <View style={s.card}>
        <View style={s.rowBetween}>
          <Text style={s.heading}>双人共同约定</Text>
          <Text style={s.counter}>第 {active.cycle} 轮 · {active.progress} / {active.target}</Text>
        </View>
        <Text style={s.caption}>非线性无限轮次：每完成 3 次打卡自动开启下一轮并获赠 +25 心动值。</Text>

        <View style={s.pillWrap}>
          {mutual.catalog.map(item => {
            const selected = item.key === active.key;
            return (
              <Pressable
                key={item.key}
                disabled={busy}
                onPress={() => {
                  if (!selected) act({ action: 'mutual_pledge', ritualKey: item.key, focus: active.focus });
                }}
                style={({ pressed }) => [s.trackPill, selected && s.trackPillActive, pressed && !busy && applePress]}
              >
                <Text style={[s.trackPillText, selected && s.trackPillTextActive]}>{item.title}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={s.progressTrack}>
          {Array.from({ length: active.target }, (_, idx) => (
            <View key={idx} style={[s.progressSeg, idx < active.progress && s.progressSegActive]} />
          ))}
        </View>

        <Text style={s.bodyMuted}>{active.subtitle}</Text>

        {editingFocus ? (
          <View style={s.focusRow}>
            <TextInput
              value={focusDraft}
              onChangeText={setFocusDraft}
              maxLength={40}
              placeholder="例如：每天写一句韩语日记"
              placeholderTextColor={colors.inkMuted}
              style={[s.input, s.flex]}
            />
            <AppleButton title="保存" variant="tinted" size="sm" shape="rounded" onPress={submitFocus} disabled={busy} />
          </View>
        ) : (
          <View style={s.rowBetween}>
            <Text style={s.caption} numberOfLines={1}>
              {active.focus ? `当轮专注：${active.focus}` : '当轮专注：自由节奏'}
            </Text>
            <Pressable onPress={() => setEditingFocus(true)} hitSlop={6} style={({ pressed }) => pressed && plainPress}>
              <Text style={s.link}>{active.focus ? '修改主题' : '设定专注主题'}</Text>
            </Pressable>
          </View>
        )}

        {active.doneToday && lastEcho ? (
          <View style={s.echoBox}>
            <Text style={s.eyebrow}>今日已达成 · 他的回声</Text>
            <Text style={s.body}>「{lastEcho.note}」</Text>
            <Text style={s.bodyMuted}>{lastEcho.echoText}</Text>
            <Text style={s.echoLine}>{lastEcho.echoLine}</Text>
            <Pressable
              hitSlop={6}
              onPress={() => speak(lastEcho.echoLine, lastEcho.lang)}
              style={({ pressed }) => [pressed && plainPress, { alignSelf: 'flex-start' }]}
            >
              <Text style={s.link}>{playing ? '停止朗读' : '听他读这句回声 ›'}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <TextInput
              value={note}
              onChangeText={setNote}
              maxLength={120}
              multiline
              placeholder={active.prompt}
              placeholderTextColor={colors.inkMuted}
              style={s.noteInput}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: share }}
              onPress={() => setShare(v => !v)}
              style={({ pressed }) => [s.shareToggle, share && s.shareToggleActive, pressed && applePress]}
            >
              <View style={[s.checkDot, share && s.checkDotActive]} />
              <Text style={[s.shareText, share && s.shareTextActive]}>
                匿名分享到同频微光广场（不含昵称，自动脱敏长数字）
              </Text>
            </Pressable>
            <AppleButton
              title={busy ? '保存中…' : '记下今天并换取回声 (+15)'}
              variant="filled"
              size="md"
              fullWidth
              disabled={busy || note.trim().length < 2}
              onPress={submitCheckin}
            />
          </>
        )}
      </View>

      <View style={s.card}>
        <View style={s.rowBetween}>
          <Text style={s.heading}>同频微光广场</Text>
          <Text style={s.caption}>匿名轻联结</Text>
        </View>
        <Text style={s.caption}>来自其他旅伴的真实学习与生活微光，点一下「同频共鸣」把温暖传回去。</Text>

        <View style={s.pillWrap}>
          {langFilterOptions.map(opt => {
            const selected = langFilter === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setLangFilter(opt.key)}
                style={({ pressed }) => [s.langChip, selected && s.langChipActive, pressed && applePress]}
              >
                <Text style={[s.langChipText, selected && s.langChipTextActive]}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {!!echoError && <Text style={s.errorText}>{echoError}</Text>}
        {echoes.map(echo => (
          <View key={echo.echoId} style={s.squareItem}>
            <View style={s.rowBetween}>
              <View style={s.tagRow}>
                <Text style={s.tagPill}>{langShort[echo.lang]}</Text>
                <Text style={s.caption}>{echo.tag}{echo.isMine ? ' · 我投递的' : ''}</Text>
              </View>
              <Text style={s.caption}>{echo.createdAt.slice(5, 10)}</Text>
            </View>
            <Text style={s.echoBody}>{echo.text}</Text>
            <View style={s.echoActions}>
              <AppleButton
                title={echo.resonatedByMe ? `已共鸣 · ${echo.resonates}` : `同频共鸣 · ${echo.resonates}`}
                variant={echo.resonatedByMe ? 'gray' : 'tinted'}
                size="sm"
                disabled={echo.resonatedByMe || echoBusy === echo.echoId}
                onPress={() => void resonate(echo)}
              />
            </View>
          </View>
        ))}
        {!echoes.length && !echoError && (
          <Text style={s.caption}>这个语种暂时还没有微光，来投递第一条吧。</Text>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 14 },
  flex: { flex: 1, gap: 4 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: radius.lg,
    padding: 15,
    backgroundColor: colors.surfaceAccent,
  },
  statusPill: { backgroundColor: colors.fillGray, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5 },
  statusPillActive: { backgroundColor: colors.appleDark },
  statusText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '600', letterSpacing: -0.1 },
  statusTextActive: { color: colors.inkInverse },
  card: {
    borderRadius: radius.xl,
    padding: 16,
    gap: 12,
    backgroundColor: colors.surface,
    ...shadows.soft,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  heading: { fontFamily: fonts.serif, color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  eyebrow: { ...typography.overline, color: colors.primaryText },
  counter: { color: colors.accentText, fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  climatePill: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  climateText: { color: colors.primaryText, fontSize: 11, fontWeight: '600' },
  mirrorNote: { fontFamily: fonts.serif, fontSize: 14.5, lineHeight: 22, color: colors.ink },
  body: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  bodyMuted: { ...typography.bodyMuted, fontSize: 13.5, lineHeight: 20 },
  caption: { ...typography.caption, lineHeight: 18 },
  link: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trackPill: { paddingHorizontal: 13, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  trackPillActive: { backgroundColor: colors.appleDark },
  trackPillText: { color: colors.inkSecondary, fontSize: 12.5, fontWeight: '600', letterSpacing: -0.1 },
  trackPillTextActive: { color: colors.inkInverse },
  progressTrack: { flexDirection: 'row', gap: 6 },
  progressSeg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted },
  progressSegActive: { backgroundColor: colors.primary },
  focusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.ink,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  noteInput: {
    minHeight: 74,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    color: colors.ink,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 21,
    textAlignVertical: 'top',
  },
  shareToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSubtle,
  },
  shareToggleActive: { backgroundColor: colors.surfaceAccent },
  checkDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  checkDotActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  shareText: { flex: 1, fontSize: 12, color: colors.inkSecondary },
  shareTextActive: { color: colors.primaryText, fontWeight: '500' },
  echoBox: {
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
    backgroundColor: colors.surfaceWarm,
  },
  echoLine: { fontFamily: fonts.serif, fontSize: 14.5, lineHeight: 22, color: colors.primaryText, fontStyle: 'italic' },
  langChip: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.fillGray },
  langChipActive: { backgroundColor: colors.appleDark },
  langChipText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '600' },
  langChipTextActive: { color: colors.inkInverse },
  squareItem: {
    borderRadius: radius.lg,
    padding: 13,
    gap: 8,
    backgroundColor: colors.surfaceSubtle,
  },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tagPill: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.primaryText,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  echoBody: { color: colors.ink, fontSize: 13.5, lineHeight: 20 },
  echoActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  errorText: { color: colors.danger, fontSize: 13 },
});
