import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { DateScene, Growth, StoryAction, SceneKey, Trip } from '../types/chat';
import { Scenery } from './Scenery';

const tabs = ['他的成长', '双人旅程', '外语进度', '专属约会'] as const;
export type Section = typeof tabs[number];

export function GrowthHeader({ growth, section, change }: {
  growth: Growth; section: Section; change: (next: Section) => void;
}) {
  const { finished, visited, dates, stage, goal } = growth;
  return <>
    <View style={s.row}>
      <Text style={s.accent}>共同成长   ✦   {stage}</Text>
      <Text style={s.small}>{finished} 段旅程  ·  {visited} 场约会</Text>
    </View>
    <View style={s.row}>
      {dates.map(d => <View key={d.key} style={[s.line, d.unlocked && s.open, !!d.card && s.saved]} />)}
    </View>
    <Text style={s.body}>{goal}</Text>
    <View style={s.tabs}>
      {tabs.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: section === t }}
        onPress={() => change(t)} style={[s.tab, section === t && s.current]}>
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
        <Text style={s.heading}>{n} 句</Text><Text style={s.small}>{title}</Text>
      </View>)}
    </View>
    <View style={s.row}>
      <Text style={[s.small, s.flex]}>首次通过后在第 1、3、7 天复习，晚练顺延，提前练习不计轮次。</Text>
      {!!onWeeklyShare && (
        <Pressable hitSlop={6} onPress={onWeeklyShare}>
          <Text style={s.mint}>本周战报海报 (+10 ♥)</Text>
        </Pressable>
      )}
    </View>
    {trips.map((trip, index) => (
      <View key={trip.key} style={s.box}>
        <View style={s.row}>
          <Text style={[s.accent, s.flex]}>{trip.title}</Text>
          <Text style={s.small}>{trip.completed} / {trip.lines.length} 句</Text>
        </View>
        {rows.filter(r => r.trip === trip.key).map(r => {
          const locked = r.step > trip.completed;
          const status = r.retry ? '再试一次' : r.ready ? '今天复习' :
            !r.passed ? (locked ? '按顺序练习' : '开始练习') :
            r.due ? r.due.slice(5).replace('-', '/') + ' 复习' : '复习完成';
          return <Pressable key={r.step} disabled={locked} style={[s.row, s.skill]}
            onPress={() => start(index, r.step)}>
            <View style={s.flex}>
              <Text style={s.body}>{r.task}</Text>
              <Text style={s.small}>{r.passed ? '已通过   ·   复习 ' + r.reviews + ' / ' + reviewCount : '待练习'}</Text>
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
      <Pressable key={d.key} disabled={!d.unlocked} onPress={() => open(d.key)} style={s.banner}>
        <Scenery scene={d.key} />
        <LinearGradient colors={[d.unlocked ? '#18122600' : '#18122666', '#181226fa']}
          style={[StyleSheet.absoluteFill, s.shade]}>
          <Text style={s.heading}>{d.name}</Text>
        </LinearGradient>
        <View style={[s.row, s.caption]}>
          <Text style={[s.flex, d.unlocked ? s.mint : s.small]}>
            {d.unlocked ? d.card?.[0] || (d.choices.length ? '故事未完' : '收到一封邀请') : d.requirement}
            {growth.scene === d.key && '  ·  当前场景'}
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
    <View style={s.banner}><Scenery scene={key} /></View>
    <View style={s.row}>
      <Text style={[s.heading, s.flex]}>{scene.name}</Text>
      <Pressable disabled={busy} hitSlop={6} onPress={() => act({ action: 'theme', scene: active ? null : key })}>
        <Text style={s.accent}>{active ? '恢复默认场景' : '设为聊天场景'}</Text>
      </Pressable>
    </View>
    <View style={s.box}>
      <View style={s.row}>{children}<Text style={[s.mint, s.flex]}>{scene.letter}</Text></View>
      <Text style={s.body}>{scene.intro}</Text>
      {!!path && <><Text style={s.accent}>✦  {path[0]}</Text><Text style={s.body}>{path[1]}</Text></>}
      {!!card && <Text style={s.accent}>✦  {options[choices[1]]}</Text>}
    </View>
    <View style={s.box}>
      {!!card && <Text style={s.heading}>{card[0]}</Text>}
      <Text style={s.english}>{english}</Text>
      <Text style={s.small}>{translation}</Text>
      <View style={s.row}>
        <Pressable hitSlop={6} onPress={() => speak(english)}>
          <Text style={s.accent}>{playing ? '停止朗读' : card ? '听他读纪念卡' : '听他读邀请'}</Text>
        </Pressable>
        {!!card && !!onShare && (
          <Pressable hitSlop={6} onPress={() => onShare('date', key)}>
            <Text style={s.mint}>分享纪念卡 (+10 ♥)</Text>
          </Pressable>
        )}
      </View>
    </View>
    {card ? <Text style={s.mint}>{scene.trait} +1   ·   已存入共同回忆（完成约会 +40 ♥）</Text> : <>
      <Text style={s.small}>选择 {choices.length + 1} / 2   ·   完成结局奖励 +40 ♥</Text>
      {options.map((label, option) => <Pressable key={label} disabled={busy} style={s.choice}
        onPress={() => act({ action: 'choose', scene: key, stage: choices.length, path: choices[0], option })}>
        <Text style={s.accent}>{label}   ›</Text>
      </Pressable>)}
    </>}
  </>;
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
  line: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#ffffff26' },
  open: { backgroundColor: '#ffbbaf' },
  saved: { backgroundColor: '#95e1cf' },
  tabs: { flexDirection: 'row', backgroundColor: '#21172d99', padding: 4, borderRadius: 24 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 20 },
  current: { backgroundColor: '#ffc4be' },
  label: { fontWeight: '600', color: '#e5d6e6', fontSize: 14 },
  selected: { color: '#35142b' },
  stat: { flex: 1, alignItems: 'center', backgroundColor: '#ffffff0f', paddingVertical: 12, borderRadius: 16, gap: 4 },
  box: { padding: 16, backgroundColor: '#1b162acc', borderRadius: 20, gap: 10 },
  skill: { borderTopWidth: 1, borderColor: '#ffffff17', paddingTop: 10 },
  heading: { fontSize: 18, lineHeight: 25, color: '#fff3eb', fontWeight: '700' },
  accent: { fontSize: 14, lineHeight: 21, color: '#ffc3b6', fontWeight: '600' },
  mint: { fontSize: 14, lineHeight: 21, color: '#a6e7cf' },
  english: { fontSize: 18, lineHeight: 25, color: '#fff4eb' },
  body: { fontSize: 15, lineHeight: 23, color: '#f9ecf3' },
  small: { fontSize: 13, lineHeight: 20, color: '#d5c9dc' },
  banner: { overflow: 'hidden', borderRadius: 20, backgroundColor: '#181226' },
  shade: { justifyContent: 'flex-end', paddingHorizontal: 15, paddingBottom: 50 },
  caption: { paddingHorizontal: 15, paddingVertical: 11 },
  choice: { padding: 14, alignItems: 'center', backgroundColor: '#ffb6b61c', borderWidth: 1, borderColor: '#ffb6b655', borderRadius: 20 },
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
    <LinearGradient colors={['#754752', '#2e243e']} style={s.box}>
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
          <View style={{ height: 4, backgroundColor: '#ffffff26', borderRadius: 2 }}>
            <View style={[s.saved, { height: 4, borderRadius: 2, width: `${100 * t.score / (points || 1)}%` }]} />
          </View>
        </View>)}
      </View>
    </LinearGradient>
    <View style={s.box}>
      <Text style={s.accent}>今日陪伴   ✦   {h.reply ? '已记录 (+20 ♥)' : '完成奖励 +20 ♥'}</Text>
      <Text style={s.body}>{h.situation}</Text>
      {h.reply ? <>
        <Text style={s.mint}>{h.reply}</Text>
        <Pressable onPress={dates}><Text style={s.accent}>查看约会邀请  ›</Text></Pressable>
      </> : h.options.map((label, option) => (
        <Pressable key={label} disabled={busy} style={[s.row, s.choice]}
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
      <Pressable onPress={() => speak(h.voice![0])}><Text style={s.accent}>{playing ? '停止朗读' : '听他的心声'}</Text></Pressable>
    </View>}
    <Text style={s.heading}>他的手记 · {h.title}　{pages.length}/{h.chapters.length}</Text>
    {pages.map(c => <View key={c.need} style={s.box}>
      <View style={s.row}>
        <Text style={s.accent}>{c.name}</Text>
        {!!onShare && (
          <Pressable hitSlop={6} onPress={() => onShare('hero', String(c.idx))}>
            <Text style={s.mint}>分享 (+10 ♥)</Text>
          </Pressable>
        )}
      </View>
      <Text style={s.body}>{c.text}</Text>
    </View>)}
    {h.chapters.filter(c => !c.text).map(c => <View style={s.row} key={c.need}>
      <Text style={s.body}>{c.name}</Text><Text style={s.small}>成长 {c.need} 点开启</Text>
    </View>)}
    <Text style={s.small}>每位搭档的性格、手记和约会分别保存。英语学习进度跟随你的账号。</Text>
  </>;
}
