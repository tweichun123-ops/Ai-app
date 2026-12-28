import React, { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Growth, Life, StoryAction } from '../types/chat';
import { Art } from './Collection';

function useHour() {
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const tick = () => setHour(new Date().getHours());
    const timer = setInterval(tick, 30000);
    const sub = AppState.addEventListener('change', tick);
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  return hour;
}

function current(life: Life, hour: number) {
  return hour >= 22 ? undefined : [...life.schedule].reverse().find(slot => hour >= slot.hour);
}

export function TodayLink({ life, open }: { life: Life; open: () => void }) {
  const slot = current(life, useHour());
  return <Pressable accessibilityRole="button" onPress={open}>
    <LinearGradient colors={['#85435f', '#4d324e']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.box, s.row]}>
      <View style={s.flex}>
        <Text style={s.gold}>他的今天  ›</Text>
        <Text style={s.light}>{slot?.task ?? '休息中'} · 已回信 {life.completed}/{life.total}</Text>
      </View>
      <Text style={s.light}>{life.ending ? '重温终章' : life.pages.length > life.completed ? '有新来信' : '今天已回信'}</Text>
    </LinearGradient>
  </Pressable>;
}

const tabs = ['今日来信', '往来信件', '隐藏事件'] as const;
type Props = { growth: Growth; busy: boolean; act: (action: StoryAction) => void;
  playing: boolean; speak: (text: string) => void; quiet: () => void };

function Reveal({ event }: { event: string }) {
  const [title, text] = event.split('｜');
  return <LinearGradient colors={['#734358', '#3e2b43']} style={s.box}>
    <Text style={s.gold}>✦　{title}</Text><Text style={s.light}>{text}</Text>
  </LinearGradient>;
}

export function LifePanel({ growth, act, busy, playing, speak, quiet }: Props) {
  const { hero, life } = growth;
  const slot = current(life, useHour());
  const [tab, setTab] = useState<typeof tabs[number]>('今日来信');
  const [number, setNumber] = useState(0);
  const page = tab === '今日来信' ? life.pages[life.pages.length - 1] :
    tab === '往来信件' ? life.pages[number - 1] : undefined;
  const count = life.secrets.filter(item => item.event).length;
  return <>
    <LinearGradient colors={['#73475b', '#33243e']} style={[s.row, s.box]}>
      <View style={{ width: '36%' }}><Art code={hero.code} /></View>
      <View style={s.flex}>
        <Text style={s.gold}>{hero.name} · {growth.day.slice(5).replace('-', '/')}</Text>
        <Text style={s.heading}>{slot ? slot.task : '休息中'}</Text>
        {life.schedule.map(item => <View key={item.hour} style={s.row}>
          <Text style={slot === item ? s.mint : s.hint}>{String(item.hour).padStart(2, '0')}:00</Text>
          <Text style={[slot === item ? s.mint : s.hint, { flex: 1 }]}>{item.task}</Text>
        </View>)}
      </View>
    </LinearGradient>
    <View style={s.row}>
      <Text style={[s.heading, { flex: 1 }]}>{life.title}</Text>
      <Text style={s.gold}>已回信 {life.completed} / {life.total}</Text>
    </View>
    <View style={s.track}>{Array.from({ length: life.total }, (_, i) =>
      <View key={i} style={[s.mark, i < life.completed && s.done]} />)}</View>
    <View style={s.row}>{tabs.map(name => <Pressable key={name} accessibilityRole="tab"
      accessibilityState={{ selected: name === tab }} style={[s.tab, name === tab && s.selected]}
      onPress={() => { quiet(); setTab(name); setNumber(0); }}>
      <Text style={tab === name ? s.ink : s.light}>{name}</Text>
    </Pressable>)}</View>
    {tab === '隐藏事件' && <>
      <Text style={s.hint}>已发现 {count} / {life.secrets.length}  ·  解锁后也能在共同回忆里重读</Text>
      {life.secrets.map((item, i) => item.event ? <Reveal key={i} event={item.event} /> :
        <View key={i} style={[s.box, s.locked]}><Text style={s.gold}>线索 0{i + 1}</Text>
          <Text style={s.light}>{item.hint}</Text></View>)}
    </>}
    {tab !== '隐藏事件' && life.ending && !number && <Reveal event={life.ending} />}
    {tab === '往来信件' && !number && <>
      {!life.completed && <Text style={s.hint}>回第一封信后，你们的往来会保存在这里。</Text>}
      {life.pages.slice(0, life.completed).reverse().map(p =>
        <Pressable key={p.number} style={[s.box, s.locked]} onPress={() => setNumber(p.number)}>
          <View style={s.row}><Text style={s.gold}>第 {p.number} 封信</Text><Text style={s.hint}>{p.day}  ›</Text></View>
          <Text style={s.light} numberOfLines={1}>{p.text}</Text>
        </Pressable>)}
    </>}
    {page && <>
      {!!number && <Pressable onPress={() => { quiet(); setNumber(0); }}><Text style={s.mint}>← 返回信箱</Text></Pressable>}
      <LinearGradient colors={['#fff3dc', '#f2d7bf']} style={s.box}>
        <View style={s.row}><Text style={s.stamp}>第 {page.number} 封信</Text>
          <Text style={s.stamp}>{page.day || growth.day}</Text></View>
        <Text selectable style={s.letter}>{page.text}</Text>
        <Pressable onPress={() => speak(page.english)} style={s.listen} accessibilityRole="button">
          <Text style={[s.ink, { flex: 1 }]}>{page.english}</Text>
          <Text style={s.stamp}>{playing ? '停止朗读' : '听他读 ›'}</Text>
        </Pressable>
        {page.answer && <>
          <Text style={s.stamp}>你写下　{page.choice}</Text>
          <Text style={s.letter}>{page.answer}</Text>
        </>}
      </LinearGradient>
      {page.options?.map((choice, option) => <Pressable key={choice} disabled={busy}
        style={s.option} onPress={() => act({ action: 'letter', index: page.number - 1, option, day: growth.day })}>
        <Text style={s.light}>{choice}</Text><Text style={s.gold}>回信 ›</Text>
      </Pressable>)}
      {!number && !life.ending && <Text style={s.hint}>{page.answer ? '已保存，明天还有一封信。' :
        '每天可回一封。选择写入信箱后保留，也会影响终章。'}中途离开不会跳过剧情。</Text>}
    </>}
  </>;
}

const s = StyleSheet.create({
  box: { borderRadius: 19, padding: 16, gap: 10 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1, gap: 6 },
  heading: { color: '#fff6eb', fontWeight: '700', fontSize: 18, lineHeight: 24 },
  gold: { color: '#ffdc9d', fontWeight: '600', fontSize: 14 },
  hint: { color: '#d5c8db', fontSize: 13, lineHeight: 20 },
  mint: { color: '#abecda', fontWeight: '600', fontSize: 13, lineHeight: 20 },
  track: { flexDirection: 'row', gap: 3 },
  mark: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#655066' },
  done: { backgroundColor: '#ffb3bc' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, backgroundColor: '#473146', borderRadius: 17 },
  selected: { backgroundColor: '#ffb4bb' },
  light: { color: '#fff1f5', fontSize: 14, lineHeight: 21 },
  ink: { color: '#492633', fontWeight: '600', fontSize: 14, lineHeight: 21 },
  stamp: { color: '#954551', fontWeight: '600', fontSize: 13, lineHeight: 20 },
  letter: { color: '#432f32', fontSize: 16, lineHeight: 26 },
  listen: { borderTopWidth: 1, borderColor: '#713d3530', paddingTop: 10, gap: 10, flexDirection: 'row', alignItems: 'center' },
  option: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, borderColor: '#ffb1b960', borderWidth: 1,
    padding: 14, borderRadius: 16, backgroundColor: '#ffbdd114' },
  locked: { backgroundColor: '#ffffff0d' },
});
