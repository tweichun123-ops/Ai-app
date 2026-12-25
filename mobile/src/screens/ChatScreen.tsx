import { Reminders } from '../components/Reminders';
import { GrowthModalContent } from '../components/GrowthModal';
import { HeartPoints } from '../components/HeartPoints';
import { ShareCardModal } from '../components/ShareCardModal';
import { current as currentReminder, watch } from '../services/notifications';
import { getFlag, setFlag } from '../services/persist';
import React, { useCallback, useRef, useState } from 'react';
import {
  AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Text, TextInput, useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Character } from '../components/Character';
import { SceneBackdrop } from '../components/Scenery';
import { Timeline } from '../components/Timeline';
import { useAccount } from '../services/session';
import { errorText } from '../services/api';
import { colors, radius, shadows } from '../theme/theme';
import { ChatAction, ChatMessage, Conversation, Memory, Mood, moods, ShareCard } from '../types/chat';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;
type Panel = 'memory' | 'bond' | 'settings' | 'timeline' | 'mood' | 'portrait' | 'growth';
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

function Bubble({ message: m, remember, practice, saved, pinned, pin, changeMood }: {
  pinned: boolean; pin: () => void; changeMood?: () => void;
  message: ChatMessage; remember: () => void; practice: (text: string) => void; saved: boolean;
}) {
  const [translate, setTranslate] = useState(false);
  const mine = m.role === 'user';
  const fix = m.correction;
  return (
    <View style={[s.turn, mine && { alignSelf: 'flex-end' }]}>
      <View style={[s.bubble, mine && s.mine]}>
        <Text selectable style={[s.speech, mine && s.mineSpeech]}>{m.text}</Text>
        {translate && !!m.translation && <Text style={[s.translation, mine && s.mineTranslation]}>{m.translation}</Text>}
      </View>
      <View style={[s.row, mine && { justifyContent: 'flex-end' }]}>
        {mine && changeMood && <Link label={m.mood ? '可能' + moods[m.mood] : '心情'} onPress={changeMood} />}
        {mine && <Link label={pinned ? '已收藏' : '收藏'} disabled={pinned} onPress={pin} />}
        {mine ? <Link label={saved ? '已记住' : '记住'} disabled={saved} onPress={remember} />
          : <Link label={translate ? '收起译文' : '查看译文'} onPress={() => setTranslate(!translate)} />}
        {m.engine === 'fallback' && <Text style={s.tiny}>模型暂不可用 · 离线回复</Text>}
        {m.engine === 'memory' && <Text style={s.tiny}>来自记忆本</Text>}
        {m.engine === 'model' && <Text style={s.tiny}>AI 回复</Text>}
      </View>
      {fix && (
        <View style={s.fix}>
          <Text style={s.fixTitle}>表达建议</Text>
          <Text selectable style={s.speech}>{fix.corrected}</Text>
          <Text style={s.note}>{fix.reason}</Text>
          <Link label="用这句再练一次" onPress={() => practice(fix.corrected)} />
        </View>
      )}
    </View>
  );
}

export function ChatScreen({ navigation }: Props) {
  const { api, profile, hearts, isVip, experiments, setHeartsBalance, setVipActive, signOut } = useAccount();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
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
  const [hasReminder, setHasReminder] = useState<boolean | null>(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(() => getFlag('nexis.push_nudge_dismissed') === '1');
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  const nudgeTracked = useRef(false);
  const input = useRef<TextInput>(null);
  const list = useRef<ScrollView>(null);
  const lock = useRef(false);
  const follow = useRef(true);
  const last = useRef({ text: '', id: '' });
  const bond = data?.bond;
  const mood = data?.messages[data.messages.length - 2]?.mood;
  const outfit = data?.companion.worn;
  const useModel = !!data?.modelHost && (model ?? data.localModel);
  const shownHearts = data?.hearts ?? hearts;
  const shownVip = data?.isVip ?? isVip;

  React.useEffect(() => watch(api.owner, () => {
    const active = navigation.getState().routes.slice(-1)[0]?.name;
    if (active === 'Chat') setPanel(undefined);
    if (active === 'Wardrobe' || active === 'OutfitDetail') navigation.popToTop();
  }), [api, navigation]);

  useFocusEffect(useCallback(() => {
    let active = true;
    setBusy(true);
    setError('');
    Promise.all([currentReminder(api.owner).catch(() => null), api.push().catch(() => null)])
      .then(([localHour, remoteStatus]) => {
        if (active) setHasReminder(Boolean(localHour || remoteStatus?.hour));
      });
    api.chat('start', { offsetMinutes: -new Date().getTimezoneOffset() }).then(result => {
      if (!active) return;
      setData(result);
      if (typeof result.hearts === 'number') setHeartsBalance(result.hearts);
      if (typeof result.isVip === 'boolean') setVipActive(result.isVip);
      if (result.nudge?.shouldPromptPush && !nudgeDismissed && !nudgeTracked.current) {
        nudgeTracked.current = true;
        void api.track('push_prompt_shown', {
          dueReviews: result.nudge.dueReviews,
          variant: experiments.contextual_push_nudge || 'control',
        });
      }
    }).catch(e => {
      if (active) setError(errorText(e));
    }).finally(() => {
      if (active) setBusy(false);
    });
    let lastHour = new Date().toDateString() + new Date().getHours();
    function checkTime() {
      const hour = new Date().toDateString() + new Date().getHours();
      if (active && hour !== lastHour && !lock.current && AppState.currentState !== 'background') {
        lastHour = hour;
        setRetry(n => n + 1);
      }
    }
    const clock = setInterval(checkTime, 60000);
    const listener = AppState.addEventListener('change', status => { if (status === 'active') checkTime(); });
    return () => { active = false; clearInterval(clock); listener.remove(); };
  }, [api, retry, setHeartsBalance, setVipActive, nudgeDismissed, experiments.contextual_push_nudge]));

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
      if (action === 'mood') { setPanel(undefined); setEditing(undefined); }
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
    <Text style={[s.note, { flex: 1, color: colors.danger }]}>{error}</Text>
    <Link label="刷新会话" onPress={() => { open(); setRetry(n => n + 1); }} />
  </View>;
  const engine = useModel ? data?.localModel ? '本地 AI' : '联网 AI' : '离线练习';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[s.root, { paddingTop: Math.max(insets.top, 14), paddingBottom: Math.max(insets.bottom, 12) }]}>
      <SceneBackdrop scene={data?.scene} />
      <View style={s.frame}>
        <View style={s.header}>
          <Pressable style={s.avatar} onPress={() => open('portrait')} accessibilityLabel="查看角色立绘">
            <Character profile={profile!} outfit={outfit} mood={mood} still={!!panel} />
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => open('settings')}>
            <Text numberOfLines={1} style={s.title}>{data?.companion.name || 'Nexis'}</Text>
            <Text style={s.tiny}>{engine} · 设置</Text>
          </Pressable>
          <Link label="计划" disabled={busy || !data} onPress={() => open('growth')} />
          <Link label="衣橱" disabled={busy} onPress={() => navigation.navigate('Wardrobe')} />
          <Link label="记忆" disabled={busy || !data} onPress={() => open('memory')} />
          <Pressable onPress={() => navigation.navigate('Subscription')} style={[s.vipChip, shownVip && s.vipChipActive]}>
            <Text style={[s.vipChipText, shownVip && s.vipChipTextActive]}>{shownVip ? '会员' : '会员'}</Text>
          </Pressable>
        </View>

        <View style={s.statusStrip}>
          <Pressable onPress={() => navigation.navigate('Wardrobe')}>
            <HeartPoints value={shownHearts} />
          </Pressable>
          {!!data?.streak?.current && (
            <Pressable onPress={() => open('growth')}>
              <Text style={s.tiny}>· 已连续 {data.streak.current} 天</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }} />
          {bond && (
            <Pressable style={s.bondPill} onPress={() => open('bond')}>
              <Text style={s.bondLabel}>Lv.{bond.level} {bond.label}</Text>
              <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, Math.max(0, fraction * 100))}%` }]} /></View>
            </Pressable>
          )}
        </View>

        {data?.nudge?.shouldPromptPush && hasReminder === false && !nudgeDismissed && (
          <View style={s.nudgeBanner}>
            <Text style={[s.tiny, { flex: 1, color: colors.inkSecondary }]}>
              {data.nudge.dueReviews > 0
                ? `有 ${data.nudge.dueReviews} 句外语到期啦，开启提醒不再错过复习`
                : '开启每日提醒，不错过复习与约会邀请'}
            </Text>
            <Pressable onPress={() => open('settings')}>
              <Text style={s.nudgeAction}>去开启</Text>
            </Pressable>
            <Pressable onPress={() => { setNudgeDismissed(true); setFlag('nexis.push_nudge_dismissed', '1'); }}>
              <Text style={s.tiny}>暂不</Text>
            </Pressable>
          </View>
        )}

        <View style={s.actions}>
          <Pressable style={s.call} disabled={busy || !data} onPress={() => data && navigation.navigate('VoiceCall', { chatId: data.sessionId, useModel, scene: data.scene, outfit: data.companion.worn })}>
            <Text style={s.callLabel}>语音通话</Text>
          </Pressable>
          <Pressable style={s.history} disabled={busy || !data}
            onPress={() => data && navigation.navigate('Journey', { chatId: data.sessionId, outfit: data.companion.worn })}>
            <Text style={s.historyLabel}>双人旅程</Text>
          </Pressable>
          <Pressable style={s.history} disabled={busy || !data} onPress={() => open('timeline')}>
            <Text style={s.historyLabel}>共同回忆</Text>
          </Pressable>
        </View>

        <ScrollView ref={list} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
          contentContainerStyle={s.thread}
          onScroll={({ nativeEvent: e }) => {
            follow.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 80;
          }} scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (data?.messages.length === 1 && !pending) list.current?.scrollTo({ y: 0, animated: false });
            else if (follow.current) list.current?.scrollToEnd({ animated: false });
          }}>
          {data && data.messages.length === 1 && (
            <View style={s.intro}>
              <Pressable style={[s.hero, height < 760 && { width: 108, height: 126 }]} onPress={() => open('portrait')}><Character profile={profile!} outfit={outfit} mood={mood} /></Pressable>
              {height >= 760 && <Text style={s.kicker}>{data.companion.language}</Text>}
              {!data.welcome && <Text style={s.heading}>{profile!.nickname}，今天想聊什么？</Text>}
            </View>
          )}
          {!!data?.welcome && data.messages.length === 1 && <View style={s.welcome}>
            <Text style={[s.note, { flex: 1 }]}>{data.welcome.text}</Text>
            <Link label="收起" onPress={() => act('dismiss')} />
          </View>}
          {data?.messages.map(m => (
            <Bubble key={m.messageId} message={m} saved={data.memories.some(note => note.text === m.text)}
              pinned={data.timeline.some(item => item.id === m.messageId)}
              pin={() => act('pin', { messageId: m.messageId })}
              changeMood={data.prefs.mood ? () => open('mood', '', m.messageId) : undefined}
              practice={fill} remember={() => open('memory', m.text)} />
          ))}
          {!!data?.welcome && data.messages.length > 1 && !pending && <View style={s.welcome}>
            <Text style={[s.note, { flex: 1 }]}>{data.welcome.text}</Text>
            <Link label="收起" onPress={() => act('dismiss')} />
          </View>}
          {!!pending && <View style={[s.bubble, s.mine, { alignSelf: 'flex-end', maxWidth: '90%' }]}>
            <Text style={[s.speech, s.mineSpeech]}>{pending}</Text>
          </View>}
          {busy && <Text accessibilityLiveRegion="polite" style={s.tiny}>{pending ? '正在回复…' : '正在同步…'}</Text>}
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
              multiline maxLength={1000} placeholder="写一句想说的话…" placeholderTextColor={colors.inkMuted} />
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
              <Text style={[s.heading, { flex: 1 }]}>{panel && ({ memory: '记忆本', bond: '对话默契', settings: '聊天设置', timeline: '共同回忆', mood: '这句话的心情', portrait: data?.companion.name || '角色立绘', growth: '每日计划与邀请' })[panel]}</Text>
              <Link label="完成" disabled={busy} onPress={() => open()} />
            </View>
            {warning}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              {panel === 'growth' && (
                <GrowthModalContent
                  onChanged={() => setRetry(n => n + 1)}
                  onOpenShareCard={card => { setPanel(undefined); setShareCard(card); }}
                />
              )}
              {panel === 'portrait' && <View style={s.gallery}><Character profile={profile!} outfit={outfit} mood={mood} /></View>}
              {panel === 'timeline' && data && <Timeline events={data.timeline} disabled={busy}
                remove={messageId => act('unpin', { messageId })} />}
              {panel === 'mood' && <>
                <Text style={s.note}>根据这句话的文字推测，可能不准。可以改选或移除标记。</Text>
                <View style={s.row}>
                  {(Object.keys(moods) as Mood[]).map(key => <Pressable key={key} style={s.chip}
                    onPress={() => act('mood', { messageId: editing, mood: key })}><Text style={s.chipText}>{moods[key]}</Text></Pressable>)}
                </View>
                <Link label="移除心情" onPress={() => act('mood', { messageId: editing, mood: null })} />
              </>}
              {panel === 'memory' && <>
                <Text style={s.note}>只有确认后才会写入记忆本，最多 20 条。删除记忆会重置模型上下文，原消息仍在聊天中。</Text>
                <TextInput placeholder="例如，我喜欢冰美式" placeholderTextColor={colors.inkMuted} style={s.editor}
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
                <Text style={s.blush}>默契度 · Lv.{bond.level} {bond.label} · {bond.points} 分</Text>
                <Text style={s.speech}>{bond.nextAt ? `再积累 ${bond.nextAt - bond.points} 分就到「${bond.nextLabel}」` : '已达到最高等级'}</Text>
                <Text style={s.note}>今日已获得 {bond.earned} / {bond.limit} 分。不同消息加 2 分，至少两个字母、汉字或数字，含连续外语字母再加 1 分。重复消息不加分，漏练不扣分。</Text>
                {bond.nextAt && <Text style={s.blush}>下一级解锁「{topics[bond.level - 1][0]}」话题</Text>}
                <Text style={s.note}>初识 0 · 熟悉 10 · 默契 30 · 知心 80 · 挚友 180</Text>
                <Text style={s.note}>双人旅程 · 已练 {data?.practiced} 句。旅程进度和默契度分开记录，答错不扣分。</Text>
                <Text style={s.tiny}>每天按设备本地日期重置当日额度，总分保留。</Text>
              </>}
              {panel === 'settings' && <>
                <Text style={s.blush}>{engine}</Text>
                <Text style={s.note}>{data?.modelHost
                  ? `开启后，${data.modelHost} 会处理本次输入、最近 8 条上下文、搭档偏好、默契度阶段和最多 5 条相关记忆。模型回复与纠错可能有误。`
                  : '当前使用本地话题和常见外语表达建议规则。用 --local-ai 启动预览可开启模型对话。'}</Text>
                {!!data?.modelHost && <Link label={useModel ? '切换到离线练习' : '启用模型对话'} onPress={() => setModel(!useModel)} />}
                <Text style={s.note}>心情提示来自文字和语音转写，可点消息下方的心情修改。关闭会移除历史标记。</Text>
                <Link label={data?.prefs.mood ? '关闭心情提示' : '开启心情提示'}
                  onPress={() => act('preferences', { mood: !data?.prefs.mood })} />
                <Text style={s.note}>每天 7 点至 22 点在聊天页问候一次。系统通知可在下方单独设置。</Text>
                <Link label={data?.prefs.greetings ? '关闭主动问候' : '开启主动问候'}
                  onPress={() => act('preferences', { greetings: !data?.prefs.greetings })} />
                <Reminders />
                <Link label="调整搭档" onPress={() => { open(); navigation.navigate('EditCompanion'); }} />
                <Text style={s.note}>本地表达建议只覆盖部分常见语法，未提示不代表完全正确。</Text>
                <Text style={s.note}>本机保留最近 40 轮对话。清空后无法恢复，记忆本、默契度和共同回忆会保留。已收藏的原文可在共同回忆中移除。</Text>
                <Link disabled={busy} label={confirm === 'clear' ? '确认清空对话' : '清空对话'}
                  onPress={() => confirm === 'clear' ? act('clear') : setConfirm('clear')} />
                <Link disabled={busy} label="退出登录" onPress={() => signOut().catch(e => setError(errorText(e)))} />
              </>}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <ShareCardModal card={shareCard} onClose={() => setShareCard(null)} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  frame: { flex: 1, width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 16 },
  header: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 8 },
  avatar: { width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.ink, fontSize: 16, fontWeight: '600', marginBottom: 1 },
  tiny: { color: colors.inkMuted, fontSize: 12, lineHeight: 17 },
  link: { color: colors.primaryText, fontSize: 13, fontWeight: '500', paddingVertical: 6 },
  vipChip: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  vipChipActive: { backgroundColor: colors.surfaceAccent, borderColor: colors.primary },
  vipChipText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '600' },
  vipChipTextActive: { color: colors.primaryText },
  statusStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  bondPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  bondLabel: { color: colors.inkSecondary, fontSize: 11, fontWeight: '600' },
  nudgeBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, marginTop: 6 },
  nudgeAction: { color: colors.primaryText, fontSize: 12, fontWeight: '700' },
  dim: { opacity: 0.45 },
  blush: { color: colors.accentText, fontSize: 14, fontWeight: '600' },
  track: { width: 48, borderRadius: 4, height: 4, backgroundColor: colors.border },
  fill: { backgroundColor: colors.accent, height: 4, borderRadius: 4 },
  actions: { flexDirection: 'row', gap: 8, paddingTop: 8, paddingBottom: 4 },
  call: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary },
  callLabel: { fontWeight: '600', color: colors.primaryText, fontSize: 13 },
  history: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  historyLabel: { fontWeight: '500', color: colors.ink, fontSize: 13 },
  welcome: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md },
  gallery: { alignSelf: 'center', width: '100%', maxWidth: 360, aspectRatio: 2 / 3, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.portraitBg },
  thread: { paddingVertical: 12, gap: 10 },
  intro: { alignItems: 'center', gap: 10, paddingVertical: 8, marginBottom: 4 },
  hero: { width: 144, height: 180, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
  kicker: { marginTop: 2, fontSize: 11, color: colors.inkMuted, letterSpacing: 1, fontWeight: '600' },
  heading: { color: colors.ink, fontSize: 18, lineHeight: 26, fontWeight: '600' },
  note: { color: colors.inkSecondary, fontSize: 14, lineHeight: 21 },
  turn: { maxWidth: '88%', alignSelf: 'flex-start', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  bubble: { paddingVertical: 12, paddingHorizontal: 15, borderRadius: radius.lg, borderBottomLeftRadius: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadows.soft },
  mine: { backgroundColor: colors.primary, borderColor: colors.primary, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: 6 },
  speech: { color: colors.ink, fontSize: 15, lineHeight: 23 },
  mineSpeech: { color: colors.inkInverse },
  translation: { color: colors.inkSecondary, fontSize: 13, lineHeight: 20, paddingTop: 8, marginTop: 8, borderTopWidth: 1, borderColor: colors.border },
  mineTranslation: { color: '#E6EFEA', borderColor: 'rgba(255,255,255,0.22)' },
  fix: { borderLeftWidth: 2.5, borderColor: colors.primary, backgroundColor: colors.surfaceAccent, borderRadius: radius.sm, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4, gap: 4, marginTop: 4 },
  fixTitle: { color: colors.primaryText, fontWeight: '600', fontSize: 12 },
  composer: { gap: 10, borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 10 },
  chip: { borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, paddingVertical: 7 },
  chipText: { color: colors.inkSecondary, fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, padding: 6, borderRadius: radius.lg, alignItems: 'center' },
  input: { flex: 1, color: colors.ink, fontSize: 15, lineHeight: 21, paddingHorizontal: 10, minHeight: 38, maxHeight: 112 },
  send: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.primary },
  sendText: { color: colors.inkInverse, fontSize: 14, fontWeight: '600' },
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.bg, width: '100%', maxWidth: 700, maxHeight: '86%', alignSelf: 'center', padding: 20, gap: 14, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: 1, borderColor: colors.border },
  editor: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, color: colors.ink, fontSize: 15, lineHeight: 22, padding: 14, minHeight: 84, textAlignVertical: 'top' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md },
});
