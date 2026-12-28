import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Growth, Keepsake, StoryAction } from '../types/chat';
import { Scenery } from './Scenery';

export type Pane = '他的今天' | '事业' | '关系' | '卡册';
export type Filter = '全部' | '星标' | Keepsake['kind'];
type Props = {
  growth: Growth; act: (action: StoryAction) => void; busy: boolean;
  open: (id: string) => void;
};
type Audio = { speak: (text: string) => void; playing: boolean };
const cells: Record<string, number> = {
  kr_college: 0, jp_senior: 1, us_executive: 2, sunny_athlete: 3, artistic_musician: 4, gentle_researcher: 5,
  ivy_senior: 0, british_gentleman: 1, urban_elite: 2,
};
const palette = { 职业: '#f3c888', 关系: '#ffb3bd', 手记: '#ccbfff', 约会: '#95e5d2' };

export function Art({ code, original = false }: { code: string; original?: boolean }) {
  const cell = cells[code] ?? 1;
  return <View style={s.art}>
    <Image accessible={false} resizeMode="stretch"
      source={original ? require('../../assets/companions.jpg') : require('../../assets/careers.jpg')}
      style={{ position: 'absolute', width: '300%', height: '200%',
        left: `${(cell % 3) * -100}%`, top: cell >= 3 ? '-100%' : '0%' }} />
  </View>;
}

export function Shortcuts({ growth, show }: { growth: Growth; show: (pane: Pane) => void }) {
  const { career, relationship, cards } = growth;
  const items: [Pane, string][] = [
    ['事业', career.role || (career.current ? '新事件' : career.completed + ' / ' + career.steps.length)],
    ['关系', relationship.pending ? '收到告白' : relationship.stage],
    ['卡册', cards.filter(c => c.unlocked).length + ' / ' + cards.length],
  ];
  return <View style={s.row}>{items.map(([label, detail]) =>
    <Pressable key={label} style={s.shortcut} accessibilityRole="button" onPress={() => show(label)}>
      <Text style={s.accent}>{label}  ›</Text><Text style={s.small}>{detail}</Text>
    </Pressable>)}</View>;
}

export function CareerPanel({ growth, act, busy, open }: Props) {
  const { hero, career: c } = growth;
  const i = c.completed;
  const points = hero.traits.reduce((n, t) => n + t.score, 0);
  return <>
    <LinearGradient colors={['#70404c', '#231c35']} style={[s.box, s.row]}>
      <View style={{ width: '42%' }}><Art code={hero.code} /></View>
      <View style={s.flex}>
        <Text style={s.gold}>职业物语  ·  已完成 {i}/{c.steps.length}</Text>
        <Text style={s.h}>{c.project}</Text>
        <Text style={s.small}>{hero.name}  ·  成长 {points}</Text>
        {c.skills.map(skill => <View style={{ gap: 4 }} key={skill.name}>
          <Text style={s.body}>{skill.name}  {skill.score}</Text>
          <View style={s.row}>{c.steps.map((step, n) =>
            <View key={step.title} style={[s.segment, n < skill.score && s.lit]} />)}</View>
        </View>)}
      </View>
    </LinearGradient>
    {c.role ? <View style={s.box}>
      <Text style={s.gold}>职业达成   ✦   {c.role}</Text>
      <Text style={s.body}>你陪他完成了「{c.project}」。四次选择都留在了你们的卡册里。</Text>
    </View> : <View style={s.box}>
      <Text style={s.h}>第 {i + 1} 章 · {c.steps[i].title}</Text>
      {c.current ? <>
        <Text style={s.body}>{c.current.prompt}</Text>
        {c.current.options.map((label, option) => <Pressable key={label} style={[s.outline, s.row]} disabled={busy}
          onPress={() => act({ action: 'career', stage: i, option })}>
          <Text style={[s.body, { flex: 1 }]}>{label}</Text><Text style={s.gold}>{c.skills[option].name} +1</Text>
        </Pressable>)}
        <Text style={s.small}>选定后保留此结局，获得剧情卡和 1 点关系进度。</Text>
      </> : <Text style={s.body}>再获得 {c.steps[i].need - points} 点成长就能开启。每日陪伴或完成一场新约会可获得 1 点。</Text>}
    </View>}
    <Text style={s.small}>{c.skills.map(t => t.name + ' → ' + t.target).join('　·　')}。四章后由较高的技能决定职业，平分时以最后一次选择为准。</Text>
    {c.steps.map((step, n) => <Pressable key={step.title} disabled={n >= i} style={s.row} onPress={() => open('career-' + n)}>
      <Text style={s.body}>0{n + 1}　{step.title}</Text>
      <Text style={n < i ? s.mint : s.small}>{n < i ? '重温剧情 ›' : n === i && c.current ? '进行中' : '成长 ' + step.need + ' 点'}</Text>
    </Pressable>)}
  </>;
}

export function RelationshipPanel({ growth, act, busy, open, speak, playing }: Props & Audio) {
  const { relationship: r, hero } = growth;
  const next = r.steps[r.index + 1];
  const [later, setLater] = useState(false);
  return <>
    <LinearGradient colors={['#824859', '#32213a']} style={[s.row, s.box]}>
      <View style={{ width: '37%' }}><Art code={hero.code} original /></View>
      <View style={s.flex}>
        <Text style={s.accent}>与 {hero.name}</Text>
        <Text style={s.h}>{r.stage}　♥ {r.points}</Text>
        <Text style={s.body}>{r.translation}</Text>
        <Pressable onPress={() => speak(r.line)} hitSlop={6}><Text style={s.mint}>{playing ? '停止朗读' : '听他用英语说 ›'}</Text></Pressable>
      </View>
    </LinearGradient>
    {r.pending ? <View style={s.box}>
      <Text style={s.gold}>一封写给你的信</Text>
      {later ? <Pressable onPress={() => setLater(false)}><Text style={s.accent}>留在心动阶段 · 再读一次 ›</Text></Pressable> : <>
        <Text style={s.body}>“我想把那些绕远的路，变成每天和你一起回家的路。你愿意和我在一起吗？”</Text>
        <Text style={s.small}>接受后确认恋爱关系。也可以以后再决定，成长和卡片都会保留。</Text>
        <Pressable style={s.cta} disabled={busy} onPress={() => act({ action: 'accept' })}>
          <Text style={s.dark}>接受他的告白</Text>
        </Pressable>
        <Pressable onPress={() => setLater(true)} disabled={busy} style={s.center}><Text style={s.accent}>以后再说</Text></Pressable>
      </>}
    </View> : <Text style={s.mint}>{next ? '再积累 ' + (next.need - r.points) + ' 点' +
      (next.name === '恋爱' ? '，就会收到他的告白。' : '，进入「' + next.name + '」。') : '一路相伴，所有关系卡都已开启。'}</Text>}
    <View style={s.box}>{r.steps.map((step, i) => (
      <Pressable key={step.name} style={[s.row, { paddingVertical: 5 }]} disabled={!i || i > r.index}
        onPress={() => open('love-' + i)}>
        <Text style={i <= r.index ? s.accent : s.small}>{i <= r.index ? '♥' : '○'}　{step.name}</Text>
        <Text style={s.small}>{i === 0 ? '初次见面' : i <= r.index ? '查看纪念卡 ›' : step.need + ' 点' + (i >= 4 ? ' · 接受告白' : '')}</Text>
      </Pressable>
    ))}</View>
    <Text style={s.small}>陪伴一天、完成一场新约会或一章职业剧情，各积累 1 点。关系属于当前搭档，与聊天亲密度分开记录。</Text>
  </>;
}

export function AlbumPanel({ growth, open, filter, setFilter }: Pick<Props, 'growth' | 'open'> & {
  filter: Filter; setFilter: (f: Filter) => void;
}) {
  const { cards, hero } = growth;
  const list = cards.filter(c => filter === '全部' || c.kind === filter || (filter === '星标' && c.starred));
  const sorted = list.filter(c => c.unlocked);
  const locked = list.filter(c => !c.unlocked);
  const filters: Filter[] = ['全部', '星标', '职业', '关系', '手记', '约会'];
  return <>
    <View style={s.row}><Text style={s.h}>专属剧情卡</Text>
      <Text style={s.gold}>已收集 {cards.filter(c => c.unlocked).length} / {cards.length}</Text></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {filters.map(t => <Pressable key={t} style={[s.chip, filter === t && s.chosen]} onPress={() => setFilter(t)}
        accessibilityState={{ selected: filter === t }}><Text style={filter === t ? s.dark : s.small}>{t}</Text></Pressable>)}
    </View>
    {!list.length && <Text style={s.body}>打开一张已解锁的卡片，点「加入星标」就能在这里找到它。</Text>}
    {Array.from({ length: Math.ceil(sorted.length / 2) }, (_, i) => (
      <View key={i} style={s.row}>
        {sorted.slice(i * 2, i * 2 + 2).map(c => (
          <Pressable key={c.id}
            style={[s.tile, { borderColor: palette[c.kind] }]}
            onPress={() => open(c.id)}>
              {c.kind === '手记' || c.scene ? (
                <LinearGradient colors={['#533856', '#231a36']} style={[StyleSheet.absoluteFill, s.center]}>
                  {c.scene ? <Scenery scene={c.scene} /> :
                    <Text style={s.paper} numberOfLines={4}>{c.text}</Text>}
                </LinearGradient>
              ) : <Art code={hero.code} original={c.kind !== '职业'} />}
              <LinearGradient colors={['#15122300', '#181125fa']} style={[StyleSheet.absoluteFill, s.bottom]}>
                <Text style={s.name}>{c.title}</Text>
              </LinearGradient>
              <Text style={[s.badge, { color: palette[c.kind] }]}>{c.starred ? '★ ' : ''}{c.kind} · {String(cards.indexOf(c) + 1).padStart(2, '0')}</Text>
          </Pressable>
        ))}
      </View>
    ))}
    {!!locked.length && <View style={s.box}>
      <Text style={s.gold}>待解锁 · {locked.length}</Text>
      {locked.map(item => <View key={item.id} style={s.row}>
        <Text style={s.accent}>{item.kind}</Text>
        <Text style={[s.small, { flex: 1 }]}>{item.requirement}</Text>
      </View>)}
    </View>}
  </>;
}

export function CardDetail({ growth, card, act, busy, speak, playing }: Omit<Props, 'open'> & Audio & { card: Keepsake }) {
  return <>
    <View style={s.row}><Text style={s.gold}>{card.kind}　/　{growth.hero.name}</Text>
      <Pressable disabled={busy} hitSlop={8} onPress={() => act({ action: 'favorite', card: card.id, enabled: !card.starred })}>
        <Text style={s.accent}>{card.starred ? '★ 取消星标' : '☆ 加入星标'}</Text>
      </Pressable>
    </View>
    {card.scene ? <View style={s.box}><Scenery scene={card.scene} /></View> :
      <View style={{ width: '64%', maxWidth: 208, alignSelf: 'center' }}>
        <Art code={growth.hero.code} original={card.kind !== '职业'} />
      </View>}
    <View style={[s.box, { borderWidth: 1, borderColor: palette[card.kind] }]}>
      <Text style={s.h}>{card.title}</Text>
      <Text style={s.body}>{card.text}</Text>
      {!!card.english && <>
        <Text style={s.mint}>{card.english}</Text>
        <Pressable hitSlop={6} onPress={() => speak(card.english!)}><Text style={s.accent}>{playing ? '停止朗读' : '听他读英文 ›'}</Text></Pressable>
      </>}
      {card.at && <Text style={s.small}>{new Date(card.at).toLocaleDateString('zh-CN')}</Text>}
    </View>
  </>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  flex: { flex: 1, gap: 8 },
  art: { width: '100%', aspectRatio: 2 / 3, overflow: 'hidden', borderRadius: 15 },
  shortcut: { flex: 1, borderRadius: 15, paddingVertical: 9, gap: 3, alignItems: 'center', backgroundColor: '#ffffff12' },
  box: { padding: 16, borderRadius: 21, gap: 13, backgroundColor: '#1d182cbd' },
  segment: { height: 4, flex: 1, backgroundColor: '#ffffff22', borderRadius: 2 },
  lit: { backgroundColor: '#fbd494' },
  center: { alignItems: 'center', justifyContent: 'center' },
  outline: { padding: 13, borderRadius: 16, borderColor: '#ffb8ae66', borderWidth: 1, backgroundColor: '#ffb8ae0d' },
  cta: { padding: 13, backgroundColor: '#ffb7bb', borderRadius: 24, alignItems: 'center' },
  h: { color: '#fff3ee', fontWeight: '700', fontSize: 20, lineHeight: 27 },
  body: { color: '#ffeff1', fontSize: 15, lineHeight: 23 },
  small: { color: '#d7cedf', fontSize: 13, lineHeight: 19 },
  gold: { color: '#ffdb9e', fontSize: 14, fontWeight: '600' },
  mint: { color: '#ace5d5', fontSize: 15, lineHeight: 22 },
  accent: { color: '#ffc1bd', fontWeight: '600', fontSize: 15 },
  dark: { color: '#341829', fontWeight: '700', fontSize: 14 },
  chip: { borderRadius: 18, paddingHorizontal: 10, paddingVertical: 9, backgroundColor: '#ffffff12' },
  chosen: { backgroundColor: '#ffc1bd' },
  paper: { paddingHorizontal: 14, fontSize: 14, lineHeight: 21, color: '#f5e1ca' },
  tile: { width: '48%', aspectRatio: 2 / 3, borderRadius: 16, borderWidth: 1, overflow: 'hidden', backgroundColor: '#1e172bbb' },
  bottom: { justifyContent: 'flex-end', padding: 12 },
  name: { fontSize: 16, lineHeight: 22, color: 'white', fontWeight: '700' },
  badge: { position: 'absolute', top: 8, left: 8, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, backgroundColor: '#151121de' },
});
