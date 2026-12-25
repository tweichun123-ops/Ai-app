import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Moment } from '../types/chat';

const titles = { secret: '隐藏事件', serial: '三十天来信 · 终章', career: '他的事业 · 职业事件', relationship: '关系纪念日', hero: '他的成长 · 私人手记', date: '专属约会 · 纪念卡', trip: '双人旅程 · 纪念卡', first: '第一次见面', level: '亲密度升级', pin: '收藏的对话', call: '语音通话', note: '记忆本' };

export function Timeline({ events, remove, disabled }: {
  events: Moment[]; remove: (id: string) => void; disabled: boolean;
}) {
  const [filter, setFilter] = useState('全部');
  const [deleting, setDeleting] = useState('');
  const rows = events.filter(e => filter === '全部' || (filter === '收藏' ? e.kind === 'pin' :
    filter === '记忆' ? e.kind === 'note' : filter === '通话' ? e.kind === 'call' : ['level', 'first', 'trip', 'date', 'hero', 'career', 'relationship', 'secret', 'serial'].includes(e.kind)));
  return (
    <View>
      <View style={s.tabs}>
        {['全部', '收藏', '记忆', '通话', '里程碑'].map(item => (
          <Pressable key={item} onPress={() => { setFilter(item); setDeleting(''); }}
            accessibilityState={{ selected: item === filter }} style={[s.tab, item === filter && s.chosen]}>
            <Text style={s.text}>{item}</Text>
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
              <Pressable disabled={disabled} onPress={() => {
                if (deleting === item.id) remove(item.id);
                else setDeleting(item.id);
              }}><Text style={s.label}>{deleting === item.id ? '确认移除收藏' : '移除收藏'}</Text></Pressable>
            </>}
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 },
  tab: { paddingVertical: 7, paddingHorizontal: 9, borderRadius: 14, backgroundColor: '#342e48' },
  chosen: { backgroundColor: '#81415c' },
  line: { borderLeftWidth: 1, borderColor: '#61455d', paddingLeft: 15, marginLeft: 6, paddingBottom: 14 },
  dot: { backgroundColor: '#ffadb2', position: 'absolute', left: -5, top: 4, width: 9, height: 9, borderRadius: 5 },
  box: { backgroundColor: '#312b43', borderRadius: 14, padding: 14, gap: 7, marginTop: 8 },
  muted: { color: '#c6bcd5', fontSize: 13, lineHeight: 19 },
  text: { color: '#fff4ee', fontSize: 14, lineHeight: 21 },
  label: { color: '#ffb4b7', fontSize: 14, fontWeight: '600', paddingVertical: 3 },
  reply: { color: '#ddd2ef', fontSize: 15, lineHeight: 22, paddingLeft: 10, borderLeftWidth: 2, borderColor: '#ab8fac' },
});
