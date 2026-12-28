import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { Growth, Keepsake, StoryAction } from '../types/chat';
import { posterLinenImage } from '../theme/assets';
import { colors, fonts, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { Scenery } from './Scenery';

export type Pane = '他的今天' | '事业' | '关系' | '卡册';
export type Filter = '全部' | '星标' | Keepsake['kind'];
type Props = {
  growth: Growth;
  act: (action: StoryAction) => void;
  busy: boolean;
  open: (id: string) => void;
};
type Audio = { speak: (text: string) => void; playing: boolean };
const cells: Record<string, number> = {
  kr_college: 0, jp_senior: 1, us_executive: 2, sunny_athlete: 3, artistic_musician: 4, gentle_researcher: 5,
  ivy_senior: 0, british_gentleman: 1, urban_elite: 2,
};
const kindColor: Record<Keepsake['kind'], string> = {
  职业: colors.accentGold,
  关系: colors.accentText,
  手记: colors.inkSecondary,
  约会: colors.primaryText,
};

export function Art({ code, original = false }: { code: string; original?: boolean }) {
  const cell = cells[code] ?? 1;
  return (
    <View style={s.art}>
      <Image
        accessible={false}
        resizeMode="stretch"
        source={original ? require('../../assets/companions.jpg') : require('../../assets/careers.jpg')}
        style={{
          position: 'absolute',
          width: '300%',
          height: '200%',
          left: `${(cell % 3) * -100}%`,
          top: cell >= 3 ? '-100%' : '0%',
        }}
      />
    </View>
  );
}

export function Shortcuts({ growth, show }: { growth: Growth; show: (pane: Pane) => void }) {
  const { career, relationship, cards } = growth;
  const items: [Pane, string, boolean][] = [
    ['事业', career.role || (career.current ? '新事件' : `${career.completed} / ${career.steps.length}`), Boolean(!career.role && career.current)],
    ['关系', relationship.pending ? '收到告白' : relationship.stage, relationship.pending],
    ['卡册', `${cards.filter(c => c.unlocked).length} / ${cards.length}`, false],
  ];
  return (
    <View style={s.row}>
      {items.map(([label, detail, highlight]) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          onPress={() => show(label)}
          style={({ pressed }) => [s.shortcut, pressed && pressFeedback]}
        >
          <Text style={s.shortcutTitle}>{label} ›</Text>
          <Text style={[s.small, highlight && s.highlightText]} numberOfLines={1}>{detail}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function CareerPanel({ growth, act, busy, open }: Props) {
  const { hero, career: c } = growth;
  const i = c.completed;
  const points = hero.traits.reduce((n, t) => n + t.score, 0);
  return (
    <>
      <View style={[s.card, s.rowTop]}>
        <View style={{ width: '40%' }}><Art code={hero.code} /></View>
        <View style={s.flex}>
          <Text style={s.eyebrow}>职业物语 · 已完成 {i}/{c.steps.length}</Text>
          <Text style={s.h}>{c.project}</Text>
          <Text style={s.small}>{hero.name} · 成长 {points}</Text>
          {c.skills.map(skill => (
            <View style={{ gap: 5, marginTop: 2 }} key={skill.name}>
              <View style={s.row}>
                <Text style={s.skillLabel}>{skill.name}</Text>
                <Text style={s.skillScore}>{skill.score}</Text>
              </View>
              <View style={s.segments}>
                {c.steps.map((step, n) => (
                  <View key={step.title} style={[s.segment, n < skill.score && s.lit]} />
                ))}
              </View>
            </View>
          ))}
        </View>
      </View>
      {c.role ? (
        <View style={s.warmCard}>
          <Text style={s.eyebrow}>职业达成 · {c.role}</Text>
          <Text style={s.body}>你陪他完成了「{c.project}」。四次选择都留在了你们的卡册里。</Text>
        </View>
      ) : (
        <View style={s.card}>
          <Text style={s.h}>第 {i + 1} 章 · {c.steps[i].title}</Text>
          {c.current ? (
            <>
              <Text style={s.body}>{c.current.prompt}</Text>
              {c.current.options.map((label, option) => (
                <Pressable
                  key={label}
                  disabled={busy}
                  onPress={() => act({ action: 'career', stage: i, option })}
                  style={({ pressed }) => [s.choice, s.row, pressed && !busy && pressFeedback]}
                >
                  <Text style={[s.body, { flex: 1 }]}>{label}</Text>
                  <Text style={s.delta}>{c.skills[option].name} +1</Text>
                </Pressable>
              ))}
              <Text style={s.small}>选定后保留此结局，获得剧情卡和 1 点关系进度。</Text>
            </>
          ) : (
            <Text style={s.bodyMuted}>再获得 {c.steps[i].need - points} 点成长就能开启。每日陪伴或完成一场新约会可获得 1 点。</Text>
          )}
        </View>
      )}
      <Text style={s.captionNote}>
        {c.skills.map(t => `${t.name} → ${t.target}`).join(' · ')}。四章后由较高的技能决定职业，平分时以最后一次选择为准。
      </Text>
      <View style={s.listCard}>
        {c.steps.map((step, n) => (
          <Pressable
            key={step.title}
            disabled={n >= i}
            onPress={() => open('career-' + n)}
            style={({ pressed }) => [
              s.row,
              s.listRow,
              n < c.steps.length - 1 && s.listDivider,
              pressed && n < i && pressFeedback,
            ]}
          >
            <Text style={[s.body, n >= i && s.mutedInk]}>0{n + 1}  {step.title}</Text>
            <Text style={n < i ? s.primaryLink : s.small}>
              {n < i ? '重温剧情 ›' : n === i && c.current ? '进行中' : `成长 ${step.need} 点`}
            </Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

export function RelationshipPanel({ growth, act, busy, open, speak, playing }: Props & Audio) {
  const { relationship: r, hero } = growth;
  const next = r.steps[r.index + 1];
  const [later, setLater] = useState(false);
  return (
    <>
      <View style={[s.card, s.rowTop]}>
        <View style={{ width: '37%' }}><Art code={hero.code} original /></View>
        <View style={s.flex}>
          <Text style={s.eyebrow}>与 {hero.name}</Text>
          <Text style={s.h}>{r.stage} · {r.points} 点</Text>
          <Text style={s.bodyMuted}>{r.translation}</Text>
          <Pressable
            onPress={() => speak(r.line)}
            hitSlop={6}
            style={({ pressed }) => [pressed && pressFeedback, { alignSelf: 'flex-start', paddingTop: 2 }]}
          >
            <Text style={s.primaryLink}>{playing ? '停止朗读' : '听他用英语说 ›'}</Text>
          </Pressable>
        </View>
      </View>
      {r.pending ? (
        <View style={s.warmCard}>
          <Text style={s.eyebrow}>一封写给你的信</Text>
          {later ? (
            <Pressable onPress={() => setLater(false)} style={({ pressed }) => pressed && pressFeedback}>
              <Text style={s.highlightText}>留在心动阶段 · 再读一次 ›</Text>
            </Pressable>
          ) : (
            <>
              <Text style={s.quote}>“我想把那些绕远的路，变成每天和你一起回家的路。你愿意和我在一起吗？”</Text>
              <Text style={s.small}>接受后确认恋爱关系。也可以以后再决定，成长和卡片都会保留。</Text>
              <Pressable
                disabled={busy}
                onPress={() => act({ action: 'accept' })}
                style={({ pressed }) => [s.cta, pressed && !busy && s.ctaPressed]}
              >
                <Text style={s.ctaText}>接受他的告白</Text>
              </Pressable>
              <Pressable
                onPress={() => setLater(true)}
                disabled={busy}
                style={({ pressed }) => [s.center, { paddingVertical: 4 }, pressed && pressFeedback]}
              >
                <Text style={s.secondaryAction}>以后再说</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <View style={s.accentPill}>
          <Text style={s.accentPillText}>
            {next
              ? `再积累 ${next.need - r.points} 点${next.name === '恋爱' ? '，就会收到他的告白。' : `，进入「${next.name}」。`}`
              : '一路相伴，所有关系卡都已开启。'}
          </Text>
        </View>
      )}
      <View style={s.listCard}>
        {r.steps.map((step, i) => {
          const unlocked = i <= r.index;
          const canOpen = i > 0 && unlocked;
          return (
            <Pressable
              key={step.name}
              disabled={!canOpen}
              onPress={() => open('love-' + i)}
              style={({ pressed }) => [
                s.row,
                s.listRow,
                i < r.steps.length - 1 && s.listDivider,
                pressed && canOpen && pressFeedback,
              ]}
            >
              <View style={s.stepLead}>
                <View style={[s.stepDot, unlocked && s.stepDotActive]} />
                <Text style={[s.body, !unlocked && s.mutedInk]}>{step.name}</Text>
              </View>
              <Text style={canOpen ? s.primaryLink : s.small}>
                {i === 0 ? '初次见面' : unlocked ? '查看纪念卡 ›' : `${step.need} 点${i >= 4 ? ' · 接受告白' : ''}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={s.captionNote}>陪伴一天、完成一场新约会或一章职业剧情，各积累 1 点。关系属于当前搭档，与对话默契度分开记录。</Text>
    </>
  );
}

export function AlbumPanel({ growth, open, filter, setFilter }: Pick<Props, 'growth' | 'open'> & {
  filter: Filter;
  setFilter: (f: Filter) => void;
}) {
  const { cards, hero } = growth;
  const list = cards.filter(c => filter === '全部' || c.kind === filter || (filter === '星标' && c.starred));
  const sorted = list.filter(c => c.unlocked);
  const locked = list.filter(c => !c.unlocked);
  const filters: Filter[] = ['全部', '星标', '职业', '关系', '手记', '约会'];
  return (
    <>
      <View style={s.row}>
        <Text style={s.h}>专属剧情卡</Text>
        <Text style={s.counter}>已收集 {cards.filter(c => c.unlocked).length} / {cards.length}</Text>
      </View>
      <View style={s.chipWrap}>
        {filters.map(t => (
          <Pressable
            key={t}
            onPress={() => setFilter(t)}
            accessibilityState={{ selected: filter === t }}
            style={({ pressed }) => [s.chip, filter === t && s.chipActive, pressed && pressFeedback]}
          >
            <Text style={[s.chipText, filter === t && s.chipTextActive]}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {!list.length && (
        <View style={s.card}>
          <Text style={s.bodyMuted}>打开一张已解锁的卡片，点「加入星标」就能在这里找到它。</Text>
        </View>
      )}
      {Array.from({ length: Math.ceil(sorted.length / 2) }, (_, i) => (
        <View key={i} style={s.rowTop}>
          {sorted.slice(i * 2, i * 2 + 2).map(c => {
            const isNoteCard = c.kind === '手记' && !c.scene;
            return (
              <Pressable
                key={c.id}
                onPress={() => open(c.id)}
                style={({ pressed }) => [s.tile, pressed && pressFeedback]}
              >
                {c.scene ? (
                  <Scenery scene={c.scene} ratio={2 / 3} />
                ) : isNoteCard ? (
                  <View style={[StyleSheet.absoluteFill, s.center]}>
                    <Image source={posterLinenImage} resizeMode="cover" accessible={false} style={s.fullImg} />
                    <View pointerEvents="none" style={s.paperVeil} />
                    <Text style={s.paper} numberOfLines={5}>{c.text}</Text>
                  </View>
                ) : (
                  <Art code={hero.code} original={c.kind !== '职业'} />
                )}
                <LinearGradient
                  colors={
                    isNoteCard
                      ? ['rgba(248,246,242,0)', 'rgba(248,246,242,0.95)']
                      : ['rgba(28,31,30,0)', 'rgba(28,31,30,0.76)']
                  }
                  style={[StyleSheet.absoluteFill, s.bottom]}
                >
                  <Text style={[s.tileTitle, isNoteCard && s.tileTitleDark]} numberOfLines={2}>{c.title}</Text>
                </LinearGradient>
                <View style={s.badgePill}>
                  <Text style={[s.badgeText, { color: kindColor[c.kind] }]}>
                    {c.starred ? '★ ' : ''}{c.kind} · {String(cards.indexOf(c) + 1).padStart(2, '0')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      {!!locked.length && (
        <View style={s.listCard}>
          <Text style={[s.eyebrow, { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 }]}>
            待解锁 · {locked.length}
          </Text>
          {locked.map((item, idx) => (
            <View
              key={item.id}
              style={[s.row, s.listRow, idx < locked.length - 1 && s.listDivider]}
            >
              <Text style={[s.kindTag, { color: kindColor[item.kind] }]}>{item.kind}</Text>
              <Text style={[s.small, { flex: 1 }]}>{item.requirement}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

export function CardDetail({ growth, card, act, busy, speak, playing }: Omit<Props, 'open'> & Audio & { card: Keepsake }) {
  return (
    <>
      <View style={s.row}>
        <Text style={[s.eyebrow, { color: kindColor[card.kind] }]}>{card.kind} / {growth.hero.name}</Text>
        <Pressable
          disabled={busy}
          hitSlop={8}
          onPress={() => act({ action: 'favorite', card: card.id, enabled: !card.starred })}
          style={({ pressed }) => pressed && !busy && pressFeedback}
        >
          <Text style={s.primaryLink}>{card.starred ? '★ 取消星标' : '☆ 加入星标'}</Text>
        </Pressable>
      </View>
      {card.scene ? (
        <View style={s.sceneWrap}>
          <Scenery scene={card.scene} ratio={16 / 9} />
        </View>
      ) : (
        <View style={s.detailArtWrap}>
          <Art code={growth.hero.code} original={card.kind !== '职业'} />
        </View>
      )}
      <View style={s.card}>
        <Text style={s.h}>{card.title}</Text>
        <Text style={s.body}>{card.text}</Text>
        {!!card.english && (
          <View style={s.quoteBox}>
            <Text style={s.english}>{card.english}</Text>
            <Pressable
              hitSlop={6}
              onPress={() => speak(card.english!)}
              style={({ pressed }) => [pressed && pressFeedback, { alignSelf: 'flex-start' }]}
            >
              <Text style={s.primaryLink}>{playing ? '停止朗读' : '听他读英文 ›'}</Text>
            </Pressable>
          </View>
        )}
        {card.at && <Text style={s.small}>{new Date(card.at).toLocaleDateString('zh-CN')}</Text>}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'stretch', gap: 12 },
  flex: { flex: 1, gap: 6, justifyContent: 'center' },
  art: { width: '100%', aspectRatio: 2 / 3, overflow: 'hidden', borderRadius: radius.md, backgroundColor: colors.portraitBg },
  fullImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  paperVeil: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(250, 247, 242, 0.78)' },
  shortcut: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: 10,
    gap: 3,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  shortcutTitle: { color: colors.ink, fontSize: 13.5, fontWeight: '600' },
  highlightText: { color: colors.accentText, fontWeight: '600' },
  card: {
    padding: 16,
    borderRadius: radius.lg,
    gap: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  warmCard: {
    padding: 16,
    borderRadius: radius.lg,
    gap: 11,
    backgroundColor: colors.surfaceWarm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  listCard: {
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.soft,
  },
  listRow: { paddingHorizontal: 14, paddingVertical: 13 },
  listDivider: { borderBottomWidth: 1, borderColor: colors.border },
  eyebrow: { ...typography.overline, color: colors.accentText },
  h: { fontFamily: fonts.serif, color: colors.ink, fontWeight: '600', fontSize: 19, lineHeight: 26 },
  body: { color: colors.ink, fontSize: 14.5, lineHeight: 22 },
  bodyMuted: { color: colors.inkSecondary, fontSize: 13.5, lineHeight: 21 },
  quote: { fontFamily: fonts.serif, color: colors.ink, fontSize: 15.5, lineHeight: 25 },
  small: { color: colors.inkMuted, fontSize: 12.5, lineHeight: 18 },
  captionNote: { color: colors.inkMuted, fontSize: 12.5, lineHeight: 19 },
  mutedInk: { color: colors.inkMuted },
  counter: { color: colors.accentText, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  skillLabel: { color: colors.inkSecondary, fontSize: 12.5, fontWeight: '500' },
  skillScore: { color: colors.primaryText, fontSize: 12.5, fontWeight: '600', fontVariant: ['tabular-nums'] },
  segments: { flexDirection: 'row', gap: 5 },
  segment: { height: 4, flex: 1, backgroundColor: colors.border, borderRadius: 2 },
  lit: { backgroundColor: colors.primary },
  center: { alignItems: 'center', justifyContent: 'center' },
  choice: {
    padding: 13,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.surfaceSubtle,
  },
  delta: { color: colors.primaryText, fontSize: 12.5, fontWeight: '600' },
  primaryLink: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  secondaryAction: { color: colors.inkSecondary, fontSize: 13.5, fontWeight: '500' },
  cta: { paddingVertical: 13, paddingHorizontal: 18, backgroundColor: colors.primary, borderRadius: radius.pill, alignItems: 'center' },
  ctaPressed: { backgroundColor: colors.primaryPressed },
  ctaText: { color: colors.inkInverse, fontWeight: '600', fontSize: 14.5 },
  accentPill: { backgroundColor: colors.surfaceAccent, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11 },
  accentPillText: { color: colors.primaryText, fontSize: 13.5, lineHeight: 20, fontWeight: '500' },
  stepLead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepDot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: 'transparent' },
  stepDotActive: { borderColor: colors.accent, backgroundColor: colors.accent },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 7, backgroundColor: colors.surfaceMuted },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: colors.inkInverse, fontWeight: '600' },
  paper: { fontFamily: fonts.serif, paddingHorizontal: 14, fontSize: 13.5, lineHeight: 22, color: colors.ink, textAlign: 'center' },
  tile: {
    width: '48%',
    aspectRatio: 2 / 3,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  bottom: { justifyContent: 'flex-end', padding: 12 },
  tileTitle: { fontFamily: fonts.serif, fontSize: 15, lineHeight: 21, color: '#FFFFFF', fontWeight: '600' },
  tileTitleDark: { color: colors.ink },
  badgePill: {
    position: 'absolute',
    top: 8,
    left: 8,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    backgroundColor: 'rgba(248, 246, 242, 0.92)',
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  kindTag: { fontSize: 12.5, fontWeight: '600', width: 34 },
  sceneWrap: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  detailArtWrap: { width: '64%', maxWidth: 216, alignSelf: 'center' },
  quoteBox: { borderTopWidth: 1, borderColor: colors.border, paddingTop: 11, gap: 6 },
  english: { fontFamily: fonts.serif, color: colors.primaryText, fontSize: 15, lineHeight: 23, fontStyle: 'italic' },
});
