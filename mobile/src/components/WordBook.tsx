import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '../theme/theme';
import { BookAction, Word, WordBook } from '../types/chat';

const categories = { slang: '俚语', rare: '生僻词', phrase: '短语', vocab: '词汇', custom: '自录' };
function category(word: Word) {
  const source = word.origin === 'ai' ? 'AI 释义' : word.origin === 'context' ? '本句义' :
    word.origin === 'book' ? '已存义' : '';
  return categories[word.type] + (source ? ' · ' + source : '');
}

const languages = { en: '英语', ja: '日语', ko: '韩语' };

function Action({ title, onPress, active, disabled, label }: {
  title: string; onPress: () => void; active?: boolean; disabled?: boolean; label?: string;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label || title} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [s.action, active && s.active, (pressed || disabled) && s.dim]}>
      <Text style={[s.actionText, active && s.white]}>{title}</Text>
    </Pressable>
  );
}

export function WordHints({ words, saved, busy, save, compact }: {
  words: Word[]; saved: string[]; busy: boolean; save: (word: Word) => void; compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!words.length) return null;
  if (compact && !expanded) {
    return <Pressable accessibilityRole="button" onPress={() => setExpanded(true)}>
      <Text style={s.more}>查看词汇 · {words.length}</Text>
    </Pressable>;
  }
  return <View style={s.hints}>
    {(expanded ? words : words.slice(0, 1)).map(word => {
      const added = saved.includes(word.key);
      return <View key={word.key} style={s.hint}>
        <View style={s.detail}>
          <Text style={s.term}><Text style={s.kind}>{category(word)}   </Text>{word.term}</Text>
          <Text style={s.meaning}>{word.meaning}</Text>
        </View>
        {added ? <Text style={s.kind}>{word.due ? '待复习' : '已收录'}</Text> :
          <Action title="＋ 生词" label={'加入生词本 ' + word.term} disabled={busy} onPress={() => save(word)} />}
      </View>;
    })}
    {(compact || words.length > 1) && <Pressable accessibilityRole="button" onPress={() => setExpanded(!expanded)}>
      <Text style={s.more}>{expanded ? '收起词汇' : '还有 ' + (words.length - 1) + ' 个表达  ›'}</Text>
    </Pressable>}
  </View>;
}

export function BookPanel({ book, busy, update, language }: {
  book: WordBook; busy: boolean; update: (action: BookAction) => Promise<boolean>; language: string;
}) {
  const [mode, setMode] = useState<'list' | 'review' | 'add'>('list');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(20);
  const [confirm, setConfirm] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const [lang, setLang] = useState<Word['lang']>(language.startsWith('ja') ? 'ja' : language.startsWith('ko') ? 'ko' : 'en');
  const current = book.items.find(item => item.next <= book.today);
  const filtered = book.items.filter(w =>
    [w.term, w.meaning, category(w), languages[w.lang]].some(t => t.toLowerCase().includes(query.trim().toLowerCase()))
  ).reverse();
  async function grade(known: boolean) {
    if (current && await update({ op: 'review', key: current.key, known })) setRevealed(false);
  }
  async function add() {
    if (await update({ op: 'custom', term, meaning, lang })) {
      setMode('list');
      setQuery('');
      setTerm('');
      setMeaning('');
    }
  }
  return <>
    <View style={s.row}>
      <Action title={'全部 ' + book.items.length} active={mode === 'list'} onPress={() => setMode('list')} />
      <Action title={'待复习 ' + book.due} active={mode === 'review'}
        onPress={() => { setRevealed(false); setMode('review'); }} />
      <Action title="手动添加" active={mode === 'add'} onPress={() => setMode('add')} />
    </View>
    {mode === 'review' && (current ? <View style={s.card}>
      <Text style={s.kind}>{languages[current.lang]}  ·  {category(current)}</Text>
      <Text selectable style={s.head}>{current.term}</Text>
      {!!current.example && <Text selectable style={s.example}>{current.example}</Text>}
      {revealed ? <>
        <Text style={s.term}>{current.meaning}</Text>
        <View style={s.row}>
          <Action title="再练一次" disabled={busy} onPress={() => grade(false)} />
          <Action title="记住了" active disabled={busy} onPress={() => grade(true)} />
        </View>
      </> : <Action title="查看释义" active disabled={busy} onPress={() => setRevealed(true)} />}
    </View> : <Text style={s.meaning}>今天没有待复习的词了。新收录的词可以马上练习。</Text>)}
    {mode === 'add' && <>
      <View style={s.row}>
        {(['en', 'ja', 'ko'] as const).map(l =>
          <Action key={l} title={languages[l]} active={lang === l} onPress={() => setLang(l)} />)}
      </View>
      <TextInput style={s.input} placeholder="词语或短语" accessibilityLabel="词语或短语"
        value={term} onChangeText={setTerm} maxLength={60} editable={!busy} />
      <TextInput style={s.input} placeholder="写下你理解的意思" accessibilityLabel="中文释义"
        value={meaning} onChangeText={setMeaning} maxLength={120} editable={!busy} />
      <Action title="加入生词本" active disabled={busy || !term.trim() || !meaning.trim()} onPress={add} />
    </>}
    {mode === 'list' && <>
      {book.items.some(w => w.origin === 'ai') &&
        <Text style={s.meaning}>AI 释义基于当时的原句，可能有误。换个语境，意思也可能不同。</Text>}
      {!book.items.length ? <Text style={s.meaning}>
        看到想记的表达，点「＋ 生词」就会连同原句一起收录。没识别到的词可以手动添加。
      </Text> : <>
        <TextInput style={s.input} placeholder="搜索词语、释义、语言或分类" accessibilityLabel="搜索生词"
          value={query} onChangeText={text => { setQuery(text); setLimit(20); setConfirm(''); }} maxLength={120} />
        <Text style={s.meaning}>清空聊天后仍保留已收录的词和原句。移除词条会一并删除原句和复习进度。</Text>
        {!filtered.length && <Text style={s.meaning}>没有匹配的词条。</Text>}
        {filtered.slice(0, limit).map(row => <View key={row.key} style={s.card}>
          <Text style={s.kind}>{languages[row.lang]}  ·  {category(row)}</Text>
          <Text selectable style={s.term}>{row.term}</Text>
          <Text selectable style={s.meaning}>{row.meaning}</Text>
          {!!row.example && <Text selectable style={s.example}>{row.example}</Text>}
          <View style={s.row}>
            <Text style={[s.meaning, s.detail]}>{row.next <= book.today ? '待复习' : '下次复习 ' + row.next}</Text>
            {confirm === row.key && <Action title="取消" onPress={() => setConfirm('')} />}
            <Action title={confirm === row.key ? '确认移除' : '移除'} disabled={busy} onPress={async () => {
              if (confirm !== row.key) setConfirm(row.key);
              else if (await update({ op: 'remove', key: row.key })) setConfirm('');
            }} />
          </View>
        </View>)}
        {filtered.length > limit && <Action title="显示更多" onPress={() => setLimit(limit + 20)} />}
      </>}
    </>}
  </>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  hints: { marginTop: 3, paddingHorizontal: 10, backgroundColor: colors.surfaceAccent, borderRadius: radius.md },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 },
  detail: { flex: 1, minWidth: 0 },
  kind: { color: colors.primaryText, fontSize: 12, fontWeight: '600' },
  term: { color: colors.ink, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  head: { color: colors.ink, fontSize: 24, fontWeight: '600', paddingVertical: 8 },
  meaning: { color: colors.inkSecondary, fontSize: 13, lineHeight: 20 },
  example: { color: colors.inkSecondary, fontSize: 15, lineHeight: 22, paddingLeft: 10, borderLeftWidth: 2, borderColor: colors.primary },
  more: { color: colors.primaryText, fontSize: 13, paddingVertical: 7 },
  card: { backgroundColor: colors.surfaceSubtle, padding: 15, gap: 8, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  action: { paddingHorizontal: 11, minHeight: 36, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.fillTinted, borderRadius: radius.pill },
  actionText: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  active: { backgroundColor: colors.primaryPressed },
  white: { color: colors.inkInverse },
  dim: { opacity: 0.5 },
  input: { padding: 12, fontSize: 15, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.ink },
});
