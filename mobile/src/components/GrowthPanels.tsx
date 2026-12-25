import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { DateScene, Growth, StoryAction, SceneKey, Trip } from '../types/chat';
import { colors, fonts, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { Scenery } from './Scenery';

const tabs = ['他的成长', '双人旅程', '外语进度', '专属约会'] as const;
export type Section = typeof tabs[number];

export function GrowthHeader({ growth, section, change }: {
  growth: Growth; section: Section; change: (next: Section) => void;
}) {
  const { finished, visited, dates, stage, goal } = growth;
  return <>
    <View style={s.row}>
      <Text style={s.accent}>共同成长 · {stage}</Text>
      <Text style={s.small}>{finished} 段旅程 · {visited} 场约会</Text>
    </View>
    <View style={s.row}>
      {dates.map(d => <View key={d.key} style={[s.line, d.unlocked && s.open, !!d.card && s.saved]} />)}
    </View>
    <Text style={s.body}>{goal}</Text>
    <View style={s.tabs}>
      {tabs.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: section === t }}
        onPress={() => change(t)}
        style={({ pressed }) => [s.tab, section === t && s.current, pressed && pressFeedback]}>
        <Text style={[s.label, section === t && s.selected]}>{t}</Text>
      </Pressable>)}
    </View>
  </>;
}

export function StudyPanel({ growth, trips, start, onWeeklyShare }: {
  growth: Growth; trips: Trip[]; start: (index: number, step: number) => void;
  onWeeklyShare?: () => void;
}) {
  const { rows, reviewCount, day } = growth;
  const stats = [
    ['今日练过', rows.filter(r => r.last === day).length],
    ['待复习', rows.filter(r => r.ready || r.retry).length],
    ['复习完成', rows.filter(r => r.reviews === reviewCount).length],
  ];
  return <>
    <View style={s.row}>
      {stats.map(([title, n]) => <View key={title} style={s.stat}>
        <Text style={s.statNum}>{n} 句</Text><Text style={s.small}>{title}</Text>
      </View>)}
    </View>
    <View style={s.row}>
      <Text style={[s.small, s.flex]}>首次通过后在第 1、3、7 天复习，晚练顺延，提前练习不计轮次。</Text>
      {!!onWeeklyShare && (
        <Pressable hitSlop={6} style={({ pressed }) => pressed && pressFeedback} onPress={onWeeklyShare}>
          <Text style={s.mint}>本周学习手记 (+10)</Text>
        </Pressable>
      )}
    </View>
    {trips.map((trip, index) => (
      <View key={trip.key} style={s.box}>
        <View style={s.row}>
          <Text style={[s.cardTitle, s.flex]}>{trip.title}</Text>
          <Text style={s.small}>{trip.completed} / {trip.lines.length} 句</Text>
        </View>
        {rows.filter(r => r.trip === trip.key).map(r => {
          const locked = r.step > trip.completed;
          const status = r.retry ? '再试一次' : r.ready ? '今天复习' :
            !r.passed ? (locked ? '按顺序练习' : '开始练习') :
            r.due ? r.due.slice(5).replace('-', '/') + ' 复习' : '复习完成';
          return <Pressable key={r.step} disabled={locked}
            style={({ pressed }) => [s.row, s.skill, pressed && !locked && pressFeedback]}
            onPress={() => start(index, r.step)}>
            <View style={s.flex}>
              <Text style={s.body}>{r.task}</Text>
              <Text style={s.small}>{r.passed ? '已通过 · 复习 ' + r.reviews + ' / ' + reviewCount : '待练习'}</Text>
            </View>
            <Text style={locked ? s.small : r.retry || r.ready ? s.accent : s.mint}>{status}{!locked && ' ›'}</Text>
          </Pressable>;
        })}
      </View>
    ))}
  </>;
}

export function DateList({ growth, open }: { growth: Growth; open: (key: SceneKey) => void }) {
  return <>
    {growth.dates.map((d) => (
      <Pressable key={d.key} disabled={!d.unlocked} onPress={() => open(d.key)}
        style={({ pressed }) => [s.banner, pressed && d.unlocked && pressFeedback]}>
        <Scenery scene={d.key} editorialTint />
        <LinearGradient colors={['rgba(31,28,26,0)', 'rgba(31,28,26,0.68)']}
          style={[StyleSheet.absoluteFill, s.shade]}>
          <Text style={s.bannerTitle}>{d.name}</Text>
        </LinearGradient>
        <View style={[s.row, s.caption]}>
          <Text style={[s.flex, d.unlocked ? s.mint : s.small]}>
            {d.unlocked ? d.card?.[0] || (d.choices.length ? '故事未完' : '收到一封邀请') : d.requirement}
            {growth.scene === d.key && ' · 当前场景'}
          </Text>
          <Text style={d.unlocked ? s.accent : s.small}>{!d.unlocked ? '未解锁' :
            d.card ? '重温 ›' : d.choices.length ? '继续 ›' : '赴约 ›'}</Text>
        </View>
      </Pressable>
    ))}
    <Text style={s.small}>场景解锁后可以用作聊天和语音通话背景。每场约会都会保留你的选择。</Text>
  </>;
}

export function Story({ scene, active, busy, playing, speak, act, onShare, children }: {
  scene: DateScene; active: boolean; busy: boolean; playing: boolean; speak: (text: string) => void;
  act: (action: StoryAction) => void; onShare?: (kind: 'date', refId: string) => void; children: React.ReactNode;
}) {
  const { key, paths, choices, card, invite } = scene;
  if (!paths || !invite) return null;
  const path = paths[choices[0]];
  const options = path ? path.slice(2) : paths.map(p => p[0]);
  const [english, translation] = card ? [card[1], card[2]] : invite;
  return <>
    <View style={s.banner}><Scenery scene={key} editorialTint /></View>
    <View style={s.row}>
      <Text style={[s.heading, s.flex]}>{scene.name}</Text>
      <Pressable disabled={busy} hitSlop={6} style={({ pressed }) => pressed && !busy && pressFeedback}
        onPress={() => act({ action: 'theme', scene: active ? null : key })}>
        <Text style={s.mint}>{active ? '恢复默认场景' : '设为聊天场景'}</Text>
      </Pressable>
    </View>
    <View style={s.box}>
      <View style={s.row}>{children}<Text style={[s.mint, s.flex]}>{scene.letter}</Text></View>
      <Text style={s.body}>{scene.intro}</Text>
      {!!path && <><Text style={s.accent}>{path[0]}</Text><Text style={s.body}>{path[1]}</Text></>}
      {!!card && <Text style={s.accent}>{options[choices[1]]}</Text>}
    </View>
    <View style={s.box}>
      {!!card && <Text style={s.heading}>{card[0]}</Text>}
      <Text style={s.english}>{english}</Text>
      <Text style={s.small}>{translation}</Text>
      <View style={s.row}>
        <Pressable hitSlop={6} style={({ pressed }) => pressed && pressFeedback} onPress={() => speak(english)}>
          <Text style={s.accent}>{playing ? '停止朗读' : card ? '听他读纪念卡' : '听他读邀请'}</Text>
        </Pressable>
        {!!card && !!onShare && (
          <Pressable hitSlop={6} style={({ pressed }) => pressed && pressFeedback} onPress={() => onShare('date', key)}>
            <Text style={s.mint}>分享纪念卡 (+10)</Text>
          </Pressable>
        )}
      </View>
    </View>
    {card ? <Text style={s.mint}>{scene.trait} +1 · 已存入共同回忆（完成奖励 +40）</Text> : <>
      <Text style={s.small}>选择 {choices.length + 1} / 2 · 完成结局奖励 +40</Text>
      {options.map((label, option) => <Pressable key={label} disabled={busy}
        style={({ pressed }) => [s.choice, pressed && !busy && pressFeedback]}
        onPress={() => act({ action: 'choose', scene: key, stage: choices.length, path: choices[0], option })}>
        <Text style={s.choiceText}>{label} ›</Text>
      </Pressable>)}
    </>}
  </>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  line: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border },
  open: { backgroundColor: colors.accent },
  saved: { backgroundColor: colors.primary },
  tabs: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, padding: 4, borderRadius: radius.md },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.sm },
  current: { backgroundColor: colors.surface, ...shadows.soft },
  label: { fontWeight: '500', color: colors.inkSecondary, fontSize: 13 },
  selected: { color: colors.ink, fontWeight: '600' },
  stat: { flex: 1, alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingVertical: 12, borderRadius: radius.md, gap: 4 },
  statNum: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 25, color: colors.ink, fontWeight: '600', fontVariant: ['tabular-nums'] },
  box: { padding: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, gap: 10 },
  cardTitle: { fontFamily: fonts.serif, fontSize: 16, lineHeight: 23, color: colors.ink, fontWeight: '600' },
  skill: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 10 },
  heading: { ...typography.h1, fontSize: 18, lineHeight: 26 },
  bannerTitle: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 27, color: colors.inkInverse, fontWeight: '600', letterSpacing: 0.3 },
  accent: { fontSize: 13, lineHeight: 20, color: colors.accentText, fontWeight: '600' },
  mint: { fontSize: 13, lineHeight: 20, color: colors.primaryText, fontWeight: '600' },
  english: { ...typography.quote, fontSize: 17, lineHeight: 26 },
  body: { ...typography.body },
  small: { ...typography.caption, lineHeight: 19 },
  banner: { overflow: 'hidden', borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  shade: { justifyContent: 'flex-end', paddingHorizontal: 16, paddingBottom: 52 },
  caption: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface },
  choice: { padding: 13, alignItems: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md },
  choiceText: { fontSize: 14, color: colors.ink, fontWeight: '500' },
});

export function HisStory({ growth, act, children, playing, speak, busy, dates, onShare }: {
  growth: Growth; act: (action: StoryAction) => void; children: React.ReactNode; busy: boolean;
  playing: boolean; speak: (text: string) => void; dates: () => void;
  onShare?: (kind: 'hero', refId: string) => void;
}) {
  const h = growth.hero;
  const points = h.traits.reduce((sum, t) => sum + t.score, 0);
  const next = h.chapters.find(c => !c.text);
  const pages = h.chapters.map((c, idx) => ({ ...c, idx })).filter(c => c.text).reverse();
  const streak = h.streak?.current ?? 0;
  return <>
    <View style={[s.box, shadows.soft]}>
      <View style={s.row}>
        {children}
        <View style={[s.flex, { gap: 6 }]}>
          <Text style={s.heading}>{h.name}</Text>
          <Text style={s.accent}>陪伴 {h.days} 天{streak > 0 ? ` · 连续 ${streak} 天` : ''} · 成长 {points}</Text>
          <Text style={s.body}>{h.tendency ? '渐渐更' + h.tendency : '等你翻开第一页'}</Text>
          <Text style={s.small}>{next ? '再得 ' + (next.need - points) + ' 点，解锁「' + next.name + '」' : '个人故事已读完'}</Text>
        </View>
      </View>
      <View style={s.row}>
        {h.traits.map(t => <View key={t.name} style={{ flex: 1, gap: 5 }}>
          <Text style={s.small}>{t.name}  {t.score}</Text>
          <View style={{ height: 4, backgroundColor: colors.surfaceMuted, borderRadius: 2 }}>
            <View style={[s.saved, { height: 4, borderRadius: 2, width: `${100 * t.score / (points || 1)}%` }]} />
          </View>
        </View>)}
      </View>
    </View>
    <View style={s.box}>
      <Text style={s.accent}>今日陪伴 · {h.reply ? '已记录 (+20)' : '完成奖励 +20'}</Text>
      <Text style={s.body}>{h.situation}</Text>
      {h.reply ? <>
        <Text style={s.mint}>{h.reply}</Text>
        <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={dates}>
          <Text style={s.accent}>查看约会邀请 ›</Text>
        </Pressable>
      </> : h.options.map((label, option) => (
        <Pressable key={label} disabled={busy}
          style={({ pressed }) => [s.row, s.choice, pressed && !busy && pressFeedback]}
          onPress={() => act({ action: 'accompany', day: growth.day, option })}>
          <Text style={[s.body, s.flex]}>{label}</Text>
          <Text style={s.accent}>{h.traits[option].name} +1</Text>
        </Pressable>
      ))}
      <Text style={s.small}>每天为他选一次，每场约会结局也会增加 1 点。中断无需补签。</Text>
    </View>
    {h.voice && <View style={s.box}>
      <Text style={s.english}>{h.voice[0]}</Text>
      <Text style={s.body}>{h.voice[1]}</Text>
      <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => speak(h.voice![0])}>
        <Text style={s.mint}>{playing ? '停止朗读' : '听他的心声'}</Text>
      </Pressable>
    </View>}
    <Text style={s.heading}>他的手记 · {h.title}　{pages.length}/{h.chapters.length}</Text>
    {pages.map(c => <View key={c.need} style={s.box}>
      <View style={s.row}>
        <Text style={s.cardTitle}>{c.name}</Text>
        {!!onShare && (
          <Pressable hitSlop={6} style={({ pressed }) => pressed && pressFeedback} onPress={() => onShare('hero', String(c.idx))}>
            <Text style={s.mint}>分享 (+10)</Text>
          </Pressable>
        )}
      </View>
      <Text style={s.body}>{c.text}</Text>
    </View>)}
    {h.chapters.filter(c => !c.text).map(c => <View style={s.row} key={c.need}>
      <Text style={s.body}>{c.name}</Text><Text style={s.small}>成长 {c.need} 点开启</Text>
    </View>)}
    <Text style={s.small}>每位搭档的性格、手记和约会分别保存。三语学习进度跟随你的账号。</Text>
  </>;
}
