import React, { useEffect, useState } from 'react';
import { AppState, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Growth, Life, StoryAction } from '../types/chat';
import { posterLinenImage } from '../theme/assets';
import { colors, fonts, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { Art } from './Collection';

function useHour() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const tick = () => setHour(new Date().getHours());
    const timer = setInterval(tick, 30000);
    const sub = AppState.addEventListener('change', tick);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return hour;
}

function current(life: Life, hour: number) {
  return hour >= 22 ? undefined : [...life.schedule].reverse().find(slot => hour >= slot.hour);
}

export function TodayLink({ life, open }: { life: Life; open: () => void }) {
  const slot = current(life, useHour());
  const statusLabel = life.ending ? '重温终章' : life.pages.length > life.completed ? '有新来信' : '今天已回信';
  const hasNew = !life.ending && life.pages.length > life.completed;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={open}
      style={({ pressed }) => [s.todayCard, s.row, pressed && pressFeedback]}
    >
      <View style={s.flex}>
        <Text style={s.eyebrow}>他的今天 ›</Text>
        <Text style={s.bodyMuted}>
          {slot?.task ?? '休息中'} · 已回信 {life.completed}/{life.total}
        </Text>
      </View>
      <View style={[s.statusPill, hasNew && s.statusPillActive]}>
        <Text style={[s.statusText, hasNew && s.statusTextActive]}>{statusLabel}</Text>
      </View>
    </Pressable>
  );
}

const tabs = ['今日来信', '往来信件', '隐藏事件'] as const;
type Props = {
  growth: Growth;
  busy: boolean;
  act: (action: StoryAction) => void;
  playing: boolean;
  speak: (text: string) => void;
  quiet: () => void;
};

function Reveal({ event }: { event: string }) {
  const [title, text] = event.split('｜');
  return (
    <View style={s.revealCard}>
      <Text style={s.revealTitle}>{title}</Text>
      <Text style={s.bodyMuted}>{text}</Text>
    </View>
  );
}

export function LifePanel({ growth, act, busy, playing, speak, quiet }: Props) {
  const { hero, life } = growth;
  const slot = current(life, useHour());
  const [tab, setTab] = useState<typeof tabs[number]>('今日来信');
  const [number, setNumber] = useState(0);
  const page = tab === '今日来信'
    ? life.pages[life.pages.length - 1]
    : tab === '往来信件' ? life.pages[number - 1] : undefined;
  const count = life.secrets.filter(item => item.event).length;
  return (
    <>
      <View style={[s.rowTop, s.card]}>
        <View style={{ width: '36%' }}><Art code={hero.code} /></View>
        <View style={s.flex}>
          <Text style={s.eyebrow}>{hero.name} · {growth.day.slice(5).replace('-', '/')}</Text>
          <Text style={s.heading}>{slot ? slot.task : '休息中'}</Text>
          <View style={{ gap: 5, marginTop: 4 }}>
            {life.schedule.map(item => (
              <View key={item.hour} style={s.scheduleRow}>
                <Text style={[s.timeText, slot === item && s.activeSlot]}>
                  {String(item.hour).padStart(2, '0')}:00
                </Text>
                <Text style={[s.taskText, slot === item && s.activeSlot]} numberOfLines={1}>
                  {item.task}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={s.row}>
        <Text style={[s.heading, { flex: 1 }]}>{life.title}</Text>
        <Text style={s.counter}>已回信 {life.completed} / {life.total}</Text>
      </View>
      <View style={s.track}>
        {Array.from({ length: life.total }, (_, i) => (
          <View key={i} style={[s.mark, i < life.completed && s.done]} />
        ))}
      </View>

      <View style={s.tabTray}>
        {tabs.map(name => (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: name === tab }}
            style={({ pressed }) => [s.tab, name === tab && s.selectedTab, pressed && pressFeedback]}
            onPress={() => {
              quiet();
              setTab(name);
              setNumber(0);
            }}
          >
            <Text style={[s.tabText, tab === name && s.selectedTabText]}>{name}</Text>
          </Pressable>
        ))}
      </View>

      {tab === '隐藏事件' && (
        <>
          <Text style={s.hint}>已发现 {count} / {life.secrets.length} · 解锁后也能在共同回忆里重读</Text>
          {life.secrets.map((item, i) =>
            item.event ? (
              <Reveal key={i} event={item.event} />
            ) : (
              <View key={i} style={s.lockedCard}>
                <Text style={s.eyebrow}>线索 0{i + 1}</Text>
                <Text style={s.bodyMuted}>{item.hint}</Text>
              </View>
            )
          )}
        </>
      )}

      {tab !== '隐藏事件' && life.ending && !number && <Reveal event={life.ending} />}

      {tab === '往来信件' && !number && (
        <>
          {!life.completed && <Text style={s.hint}>回第一封信后，你们的往来会保存在这里。</Text>}
          {life.pages.slice(0, life.completed).reverse().map(p => (
            <Pressable
              key={p.number}
              onPress={() => setNumber(p.number)}
              style={({ pressed }) => [s.card, pressed && pressFeedback]}
            >
              <View style={s.row}>
                <Text style={s.eyebrow}>第 {p.number} 封信</Text>
                <Text style={s.hint}>{p.day} ›</Text>
              </View>
              <Text style={s.bodyMuted} numberOfLines={1}>{p.text}</Text>
            </Pressable>
          ))}
        </>
      )}

      {page && (
        <>
          {!!number && (
            <Pressable
              onPress={() => {
                quiet();
                setNumber(0);
              }}
              style={({ pressed }) => [pressed && pressFeedback, { alignSelf: 'flex-start' }]}
            >
              <Text style={s.primaryLink}>← 返回信箱</Text>
            </Pressable>
          )}
          <View style={s.stationery}>
            <Image source={posterLinenImage} resizeMode="cover" accessible={false} style={s.stationeryBg} />
            <View pointerEvents="none" style={s.stationeryVeil} />
            <View style={s.stationeryBody}>
              <View style={s.row}>
                <Text style={s.stamp}>第 {page.number} 封信</Text>
                <Text style={s.stamp}>{page.day || growth.day}</Text>
              </View>
              <Text selectable style={s.letter}>{page.text}</Text>
              <Pressable
                onPress={() => speak(page.english)}
                accessibilityRole="button"
                style={({ pressed }) => [s.listen, pressed && pressFeedback]}
              >
                <Text style={[s.english, { flex: 1 }]}>{page.english}</Text>
                <Text style={s.primaryLink}>{playing ? '停止朗读' : '听他读 ›'}</Text>
              </Pressable>
              {page.answer && (
                <View style={s.replyBlock}>
                  <Text style={s.stamp}>你写下  {page.choice}</Text>
                  <Text style={s.letter}>{page.answer}</Text>
                </View>
              )}
            </View>
          </View>
          {page.options?.map((choice, option) => (
            <Pressable
              key={choice}
              disabled={busy}
              onPress={() => act({ action: 'letter', index: page.number - 1, option, day: growth.day })}
              style={({ pressed }) => [s.option, pressed && !busy && pressFeedback]}
            >
              <Text style={[s.body, { flex: 1 }]}>{choice}</Text>
              <Text style={s.primaryLink}>回信 ›</Text>
            </Pressable>
          ))}
          {!number && !life.ending && (
            <Text style={s.hint}>
              {page.answer ? '已保存，明天还有一封信。' : '每天可回一封。选择写入信箱后保留，也会影响终章。'}
              中途离开不会跳过剧情。
            </Text>
          )}
        </>
      )}
    </>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 16,
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  todayCard: {
    borderRadius: radius.lg,
    padding: 15,
    gap: 10,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  revealCard: {
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    backgroundColor: colors.surfaceWarm,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lockedCard: {
    borderRadius: radius.lg,
    padding: 15,
    gap: 6,
    backgroundColor: colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  rowTop: { flexDirection: 'row', gap: 12, alignItems: 'stretch' },
  scheduleRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1, gap: 5, justifyContent: 'center' },
  heading: { fontFamily: fonts.serif, color: colors.ink, fontWeight: '600', fontSize: 18, lineHeight: 24 },
  revealTitle: { fontFamily: fonts.serif, color: colors.accentText, fontWeight: '600', fontSize: 15.5, lineHeight: 22 },
  eyebrow: { ...typography.overline, color: colors.accentText },
  counter: { color: colors.accentText, fontWeight: '600', fontSize: 13, fontVariant: ['tabular-nums'] },
  hint: { color: colors.inkMuted, fontSize: 12.5, lineHeight: 19 },
  timeText: { color: colors.inkMuted, fontSize: 12.5, lineHeight: 18, fontVariant: ['tabular-nums'], width: 42 },
  taskText: { color: colors.inkSecondary, fontSize: 13, lineHeight: 18, flex: 1 },
  activeSlot: { color: colors.primaryText, fontWeight: '600' },
  statusPill: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.border },
  statusPillActive: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  statusText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '500' },
  statusTextActive: { color: colors.primaryText, fontWeight: '600' },
  track: { flexDirection: 'row', gap: 3 },
  mark: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: colors.border },
  done: { backgroundColor: colors.primary },
  tabTray: { flexDirection: 'row', gap: 4, backgroundColor: colors.surfaceMuted, padding: 4, borderRadius: radius.md },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.sm },
  selectedTab: { backgroundColor: colors.surface, ...shadows.soft },
  tabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500' },
  selectedTabText: { color: colors.ink, fontWeight: '600' },
  body: { color: colors.ink, fontSize: 14, lineHeight: 21 },
  bodyMuted: { color: colors.inkSecondary, fontSize: 13.5, lineHeight: 21 },
  primaryLink: { color: colors.primaryText, fontWeight: '600', fontSize: 13 },
  stationery: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.posterTop,
    ...shadows.soft,
  },
  stationeryBg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  stationeryVeil: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(250, 247, 242, 0.78)' },
  stationeryBody: { padding: 18, gap: 12 },
  stamp: { color: colors.accentText, fontWeight: '600', fontSize: 12.5, lineHeight: 19 },
  letter: { fontFamily: fonts.serif, color: colors.ink, fontSize: 16, lineHeight: 27 },
  english: { fontFamily: fonts.serif, color: colors.inkSecondary, fontSize: 14, lineHeight: 21, fontStyle: 'italic' },
  listen: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 11, gap: 10, flexDirection: 'row', alignItems: 'center' },
  replyBlock: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 11, gap: 6 },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    borderColor: colors.border,
    borderWidth: 1,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    ...shadows.soft,
  },
});
