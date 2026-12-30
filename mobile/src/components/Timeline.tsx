import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Moment } from '../types/chat';
import { colors, pressFeedback, radius, typography } from '../theme/theme';

const titles = {
  mutual: '双向约定 · 回声',
  secret: '隐藏事件',
  serial: '三十天来信 · 终章',
  career: '他的事业 · 职业事件',
  relationship: '关系纪念日',
  hero: '他的成长 · 私人手记',
  date: '专属约会 · 纪念卡',
  trip: '双人旅程 · 纪念卡',
  first: '第一次见面',
  level: '默契度升级',
  pin: '收藏的对话',
  call: '语音通话',
  note: '记忆本',
};

export function Timeline({ events, remove, disabled }: {
  events: Moment[]; remove: (id: string) => void; disabled: boolean;
}) {
  const [filter, setFilter] = useState('全部');
  const [deleting, setDeleting] = useState('');
  const rows = events.filter(e => filter === '全部' || (filter === '收藏' ? e.kind === 'pin' :
    filter === '记忆' ? e.kind === 'note' : filter === '通话' ? e.kind === 'call' : ['level', 'first', 'trip', 'date', 'hero', 'career', 'relationship', 'secret', 'serial', 'mutual'].includes(e.kind)));
  return (
    <View>
      <View style={s.tabs}>
        {['全部', '收藏', '记忆', '通话', '里程碑'].map(item => (
          <Pressable key={item} onPress={() => { setFilter(item); setDeleting(''); }}
            accessibilityState={{ selected: item === filter }}
            style={({ pressed }) => [s.tab, item === filter && s.chosen, pressed && pressFeedback]}>
            <Text style={[s.tabText, item === filter && s.tabTextChosen]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      {!rows.length && <Text style={s.muted}>这里还没有记录。点击聊天中的「收藏」可留下一段对话。</Text>}
      {rows.map(item => (
        <View key={item.id} style={s.line}>
          <View style={s.dot} />
          <Text style={s.muted}>{new Date(item.at).toLocaleString('zh-CN', { hour12: false })}</Text>
          <View style={s.box}>
            <Text style={s.label}>{titles[item.kind]}{item.kind === 'level' ? '  ·  Lv.' + item.level : ''}</Text>
            {item.kind === 'first' && <Text style={s.text}>从这一刻起，我们有了第一段共同回忆。</Text>}
            {item.kind === 'call' && <Text style={s.text}>{item.turns} 轮对话 · {Math.floor((item.seconds || 0) / 60)} 分 {(item.seconds || 0) % 60} 秒</Text>}
            {!!item.text && <Text selectable style={s.text}>{item.text}</Text>}
            {item.kind === 'pin' && <>
              <Text selectable style={s.reply}>{item.reply}</Text>
              <Pressable disabled={disabled} style={({ pressed }) => pressed && !disabled && pressFeedback} onPress={() => {
                if (deleting === item.id) remove(item.id);
                else setDeleting(item.id);
              }}><Text style={s.action}>{deleting === item.id ? '确认移除收藏' : '移除收藏'}</Text></Pressable>
            </>}
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 },
  tab: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.fillGray },
  chosen: { backgroundColor: colors.appleDark },
  tabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', letterSpacing: -0.1 },
  tabTextChosen: { color: colors.inkInverse, fontWeight: '600' },
  line: { borderLeftWidth: 1, borderColor: colors.border, paddingLeft: 15, marginLeft: 6, paddingBottom: 14 },
  dot: { backgroundColor: colors.accent, position: 'absolute', left: -4.5, top: 5, width: 8, height: 8, borderRadius: 4 },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, gap: 7, marginTop: 8 },
  muted: { ...typography.caption },
  text: { ...typography.body },
  label: { ...typography.overline, letterSpacing: 0.4, fontSize: 12 },
  action: { color: colors.primaryText, fontSize: 13, fontWeight: '600', paddingVertical: 2 },
  reply: { ...typography.bodyMuted, fontSize: 14, lineHeight: 21, paddingLeft: 10, borderLeftWidth: 2, borderColor: colors.borderStrong },
});
