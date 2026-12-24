import React, { useCallback, useRef, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Portrait } from '../components/Portrait';
import { useAccount } from '../services/session';
import { errorText } from '../services/api';
import { ChatAction, ChatMessage, Conversation, Memory } from '../types/chat';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;
type Panel = 'memory' | 'bond' | 'settings';
const starters = [
  ['今天的心情', 'I had a long day at work.'],
  ['咖啡馆', 'Can I get an iced latte?'],
  ['练习纠错', 'I go to school yesterday.'],
  ['周末计划', 'What should we do this weekend?'],
  ['回忆一下', 'What do you remember about me?'],
];

const topics = [
  ['一起旅行', 'Where should we go on our next trip?'],
  ['工作小事', 'Can we practice a client meeting together?'],
  ['最近的压力', 'I feel stressed. Can we talk about it?'],
  ['未来的愿望', 'What is one dream you want to pursue?'],
];

function Link({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={4}>
      <Text style={[s.link, disabled && s.dim]}>{label}</Text>
    </Pressable>
  );
}

function Bubble({ message: m, remember, practice, saved }: {
  message: ChatMessage; remember: () => void; practice: (text: string) => void; saved: boolean;
}) {
  const [translate, setTranslate] = useState(false);
  const mine = m.role === 'user';
  const fix = m.correction;
  return (
    <View style={[s.turn, mine && { alignSelf: 'flex-end' }]}>
      <View style={[s.bubble, mine && s.mine]}>
        <Text selectable style={[s.speech, mine && { color: '#35152c' }]}>{m.text}</Text>
        {translate && !!m.translation && <Text style={s.translation}>{m.translation}</Text>}
      </View>
      <View style={[s.row, mine && { justifyContent: 'flex-end' }]}>
        {mine ? <Link label={saved ? '已记住' : '记住'} disabled={saved} onPress={remember} />
          : <Link label={translate ? '收起译文' : '查看译文'} onPress={() => setTranslate(!translate)} />}
        {m.engine === 'fallback' && <Text style={s.tiny}>模型暂不可用 · 离线回复</Text>}
        {m.engine === 'memory' && <Text style={s.tiny}>来自记忆本</Text>}
        {m.engine === 'model' && <Text style={s.tiny}>AI 回复</Text>}
      </View>
      {fix && (
        <View style={s.fix}>
          <Text style={s.fixTitle}>英语纠错</Text>
          <Text selectable style={s.speech}>{fix.corrected}</Text>
          <Text style={s.note}>{fix.reason}</Text>
          <Link label="用这句再练一次" onPress={() => practice(fix.corrected)} />
        </View>
      )}
    </View>
  );
}

export function ChatScreen({ navigation }: Props) {
  const { api, profile, signOut } = useAccount();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Conversation>();
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<Panel>();
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<string>();
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [model, setModel] = useState<boolean>();
  const [retry, setRetry] = useState(0);
  const input = useRef<TextInput>(null);
  const list = useRef<ScrollView>(null);
  const lock = useRef(false);
  const follow = useRef(true);
  const last = useRef({ text: '', id: '' });
  const bond = data?.bond;
  const useModel = !!data?.modelHost && (model ?? data.localModel);

  useFocusEffect(useCallback(() => {
    let active = true;
    setBusy(true);
    setError('');
    api.chat('start').then(result => {
      if (active) setData(result);
    }).catch(e => {
      if (active) setError(errorText(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [api, retry]));

  function open(next?: Panel, text = '', id?: string) {
    if (busy) return;
    setPanel(next);
    setNote(text.slice(0, 160));
    setEditing(id);
    setConfirm('');
    setError('');
  }

  async function act(action: ChatAction, body: object = {}) {
    if (busy || lock.current || !data) return;
    lock.current = true;
    setError('');
    setBusy(true);
    try {
      const result = await api.chat(action, { sessionId: data.sessionId, ...body });
      setData(result);
      if (action === 'messages' || action === 'clear') {
        follow.current = true;
        setDraft('');
        last.current = { text: '', id: '' };
        setPanel(undefined);
      }
      if (action === 'remember' || action === 'forget') {
        setNote('');
        setEditing(undefined);
      }
      setConfirm('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
      setPending('');
    }
  }

  function send() {
    const text = draft.trim();
    if (!text || busy || !data || lock.current) return;
    if (last.current.text !== text) last.current = { text, id: Date.now() + '_' + Math.random().toString(36).slice(2) };
    follow.current = true;
    setPending(text);
    act('messages', { text, clientId: last.current.id, useModel });
  }

  function fill(text: string) {
    if (busy) return;
    setDraft(text.slice(0, 1000));
    input.current?.focus();
  }

  const prompts = [...topics.slice(0, (bond?.level || 1) - 1).reverse(), ...starters];
  const fraction = bond && bond.nextAt ? (bond.points - bond.start) / (bond.nextAt - bond.start) : 1;
  const warning = !!error && <View style={s.row}>
    <Text style={[s.note, { flex: 1, color: '#ffb4ae' }]}>{error}</Text>
    <Link label="刷新会话" onPress={() => { open(); setRetry(n => n + 1); }} />
  </View>;
  const engine = useModel ? data?.localModel ? '本地 AI' : '联网 AI' : '离线练习';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[s.root, { paddingTop: Math.max(insets.top, 15), paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={s.frame}>
        <View style={s.header}>
          <Pressable style={s.avatar} onPress={() => open('settings')} accessibilityLabel="聊天设置">
            <Portrait profile={profile!} outfit={data?.companion.worn || undefined} />
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => open('settings')}>
            <Text numberOfLines={1} style={s.title}>{data?.companion.name || 'Nexis'}</Text>
            <Text style={s.tiny}>{engine} · 设置</Text>
          </Pressable>
          <Link label="衣橱" disabled={busy} onPress={() => navigation.navigate('Wardrobe')} />
          <Link label="记忆本" disabled={busy || !data} onPress={() => open('memory')} />
        </View>
        {bond && <Pressable style={s.strip} onPress={() => open('bond')}>
          <Text style={s.blush}>♥  Lv.{bond.level}  {bond.label}</Text>
          <View style={s.track}><View style={[s.fill, { width: `${fraction * 100}%` }]} /></View>
          <Text style={s.tiny}>{bond.points}{bond.nextAt ? ' / ' + bond.nextAt : ' 分'}{bond.gain ? '   +' + bond.gain : ''}  ›</Text>
        </Pressable>}
        <ScrollView ref={list} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.thread}
          onScroll={({ nativeEvent: e }) => {
            follow.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 80;
          }} scrollEventThrottle={100}
          onContentSizeChange={() => { if (follow.current) list.current?.scrollToEnd({ animated: false }); }}>
          {data && data.messages.length === 1 && (
            <View style={s.intro}>
              <View style={s.hero}><Portrait profile={profile!} outfit={data.companion.worn || undefined} /></View>
              <Text style={s.kicker}>N E X I S   ✦   {data.companion.language}</Text>
              <Text style={s.heading}>{profile!.nickname}，今天想聊什么？</Text>
              <Text style={s.note}>说错也没关系，随时可以再练一次。</Text>
            </View>
          )}
          {data?.messages.map(m => (
            <Bubble key={m.messageId} message={m} saved={data.memories.some(note => note.text === m.text)}
              practice={fill} remember={() => open('memory', m.text)} />
          ))}
          {!!pending && <View style={[s.bubble, s.mine, { alignSelf: 'flex-end', maxWidth: '90%' }]}>
            <Text style={[s.speech, { color: '#35152c' }]}>{pending}</Text>
          </View>}
          {busy && <Text accessibilityLiveRegion="polite" style={s.note}>{pending ? '正在回复…' : '正在同步…'}</Text>}
        </ScrollView>
        {!panel && warning}
        <View style={s.composer}>
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}>
            {prompts.map(([label, value]) => (
              <Pressable key={label} style={s.chip} disabled={busy} onPress={() => fill(value)}>
                <Text style={s.chipText}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={s.inputRow}>
            <TextInput ref={input} value={draft} onChangeText={setDraft} editable={!busy} style={s.input}
              multiline maxLength={1000} placeholder="写一句想说的话…" placeholderTextColor="#a29bb3" />
            <Pressable accessibilityRole="button" onPress={send} disabled={busy || !data || !draft.trim()}
              style={[s.send, (busy || !draft.trim()) && s.dim]}>
              <Text style={s.sendText}>发送</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <Modal visible={!!panel} animationType="slide" transparent onRequestClose={() => open()}>
        <KeyboardAvoidingView style={s.scrim} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[s.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={s.row}>
              <Text style={[s.heading, { flex: 1 }]}>{panel === 'memory' ? '记忆本' : panel === 'bond' ? '我们的默契' : '聊天设置'}</Text>
              <Link label="完成" disabled={busy} onPress={() => open()} />
            </View>
            {warning}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              {panel === 'memory' && <>
                <Text style={s.note}>只有确认后才会写入记忆本，最多 20 条。删除记忆会重置模型上下文，原消息仍在聊天中。</Text>
                <TextInput placeholder="例如，我喜欢冰美式" placeholderTextColor="#afa5c4" style={s.editor}
                  value={note} onChangeText={setNote} multiline editable={!busy} maxLength={160} />
                <View style={s.row}>
                  <Text style={[s.tiny, { flex: 1 }]}>{note.length} / 160</Text>
                  {editing && <Link label="取消编辑" onPress={() => open('memory')} />}
                  <Link disabled={busy || !note.trim()} label={editing ? '保存修改' : '保存记忆'}
                    onPress={() => act('remember', { memoryId: editing, text: note.trim() })} />
                </View>
                {data?.memories.map((m: Memory) => <View key={m.id} style={s.box}>
                  <Text style={s.speech}>{m.text}</Text>
                  <View style={s.row}>
                    <Link label="编辑" onPress={() => open('memory', m.text, m.id)} />
                    <Link label={confirm === m.id ? '确认删除' : '删除'}
                      onPress={() => confirm === m.id ? act('forget', { memoryId: m.id }) : setConfirm(m.id)} />
                  </View>
                </View>)}
                {!data?.memories.length && <Text style={s.tiny}>还没有记忆。也可以点自己消息下方的「记住」。</Text>}
              </>}
              {panel === 'bond' && bond && <>
                <Text style={s.blush}>亲密度  ·  Lv.{bond.level} {bond.label}  ·  {bond.points} 分</Text>
                <Text style={s.speech}>{bond.nextAt ? `再积累 ${bond.nextAt - bond.points} 分就到「${bond.nextLabel}」` : '已达到最高等级'}</Text>
                <Text style={s.note}>今日已获得 {bond.earned} / {bond.limit} 分。不同消息加 2 分，至少两个字母、汉字或数字，含连续英文字母再加 1 分。重复消息不加分，漏练不扣分。</Text>
                {bond.nextAt && <Text style={s.blush}>下一级解锁「{topics[bond.level - 1][0]}」话题</Text>}
                <Text style={s.note}>初识 0 · 熟悉 10 · 默契 30 · 知心 80 · 挚友 180</Text>
                <Text style={s.tiny}>每天北京时间零点重置当日额度，总分保留。</Text>
              </>}
              {panel === 'settings' && <>
                <Text style={s.blush}>{engine}</Text>
                <Text style={s.note}>{data?.modelHost
                  ? `开启后，${data.modelHost} 会处理本次输入、最近 8 条上下文、搭档偏好、亲密度阶段和最多 5 条相关记忆。模型回复与纠错可能有误。`
                  : '当前使用本地话题和常见英文纠错规则。用 --local-ai 启动预览可开启模型对话。'}</Text>
                {!!data?.modelHost && <Link label={useModel ? '切换到离线练习' : '启用模型对话'} onPress={() => setModel(!useModel)} />}
                <Link label="调整搭档" onPress={() => { open(); navigation.navigate('EditCompanion'); }} />
                <Text style={s.note}>本地纠错只覆盖部分常见语法，未提示不代表完全正确。
                </Text>
                <Text style={s.note}>本机保留最近 40 轮对话。清空后无法恢复，记忆本和亲密度会保留。</Text>
                <Link disabled={busy} label={confirm === 'clear' ? '确认清空对话' : '清空对话'}
                  onPress={() => confirm === 'clear' ? act('clear') : setConfirm('clear')} />
                <Link disabled={busy} label="退出登录" onPress={() => signOut().catch(e => setError(errorText(e)))} />
              </>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#151320' },
  frame: { flex: 1, width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 16 },
  header: { flexDirection: 'row', gap: 14, alignItems: 'center', paddingVertical: 8 },
  avatar: { width: 46, height: 46, borderRadius: 23, overflow: 'hidden' },
  title: { color: '#fff5ee', fontSize: 17, fontWeight: '700', marginBottom: 3 },
  tiny: { color: '#b9aec9', fontSize: 12, lineHeight: 18 },
  link: { color: '#ffb8bf', fontSize: 14, fontWeight: '600', paddingVertical: 8 },
  dim: { opacity: 0.48 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#282237',
    borderRadius: 15, paddingVertical: 11, paddingHorizontal: 14, marginTop: 6 },
  blush: { color: '#ffb2b7', fontSize: 14, fontWeight: '600' },
  track: { flex: 1, borderRadius: 8, height: 5, backgroundColor: '#494057' },
  fill: { backgroundColor: '#ff91a3', height: 5, borderRadius: 8 },
  thread: { paddingVertical: 18, gap: 10 },
  intro: { alignItems: 'center', gap: 10, paddingVertical: 16, marginBottom: 10 },
  hero: { width: 128, height: 158, borderRadius: 64, overflow: 'hidden' },
  kicker: { marginTop: 6, fontSize: 11, color: '#ffc3b5', letterSpacing: 1.3, fontWeight: '700' },
  heading: { color: '#fff3ea', fontSize: 20, lineHeight: 28, fontWeight: '700' },
  note: { color: '#d0c6dc', fontSize: 14, lineHeight: 22 },
  turn: { maxWidth: '91%', alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  bubble: { paddingVertical: 13, paddingHorizontal: 16, borderRadius: 20,
    borderBottomLeftRadius: 5, backgroundColor: '#302b42' },
  mine: { backgroundColor: '#ffb8bb', borderBottomLeftRadius: 20, borderBottomRightRadius: 5 },
  speech: { color: '#fffbf9', fontSize: 16, lineHeight: 25 },
  translation: { color: '#e4d6f2', fontSize: 14, lineHeight: 22, paddingTop: 9, marginTop: 9,
    borderTopWidth: 1, borderColor: '#534a63' },
  fix: { borderLeftWidth: 3, borderColor: '#96d8cc', backgroundColor: '#222e36',
    borderRadius: 13, paddingHorizontal: 15, paddingTop: 12, paddingBottom: 4, gap: 5 },
  fixTitle: { color: '#a0e0d3', fontWeight: '700', fontSize: 13 },
  composer: { gap: 12, borderTopColor: '#302b40', borderTopWidth: 1, paddingTop: 12 },
  chip: { borderRadius: 18, borderWidth: 1, borderColor: '#484057', paddingHorizontal: 12, paddingVertical: 8 },
  chipText: { color: '#ded3ed', fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 8, backgroundColor: '#2b273d', padding: 7, borderRadius: 24, alignItems: 'center' },
  input: { flex: 1, color: '#fff', fontSize: 16, lineHeight: 22, paddingHorizontal: 10, minHeight: 40, maxHeight: 114 },
  send: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, backgroundColor: '#ffa4b2' },
  sendText: { color: '#421c2e', fontSize: 15, fontWeight: '700' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(4,3,12,.65)' },
  sheet: { backgroundColor: '#211d32', width: '100%', maxWidth: 700, maxHeight: '86%',
    alignSelf: 'center', padding: 22, gap: 14, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  editor: { backgroundColor: '#332d47', borderRadius: 16, color: '#fff', fontSize: 16, lineHeight: 22,
    padding: 14, minHeight: 84, textAlignVertical: 'top' },
  box: { backgroundColor: '#302940', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 15 },
});
