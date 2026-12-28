import React, { useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Character } from '../components/Character';
import { SceneBackdrop } from '../components/Scenery';
import { useAccount } from '../services/session';
import { articulation, Mouth } from '../services/articulation';
import { listen, read } from '../services/voice';
import { errorText } from '../services/api';
import { colors, fonts, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';
import { moods, VoiceTurn } from '../types/chat';

type Props = NativeStackScreenProps<RootStackParamList, 'VoiceCall'>;
const phases = {
  idle: '准备接通',
  joining: '正在接通',
  listening: '正在听',
  waiting: '正在回复',
  speaking: '正在朗读',
  paused: '麦克风已关闭',
  leaving: '通话已结束',
};
type Phase = keyof typeof phases;
const stylesByVoice = { kr_soft: [1, 0.9], jp_cool: [1, 1], en_deep: [0.8, 0.93] };

export function VoiceCallScreen({ route, navigation }: Props) {
  const { api, profile } = useAccount();
  const { chatId, useModel } = route.params;
  const inset = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('idle');
  const [mouth, setMouth] = useState<Mouth>('rest');
  const [partial, setPartial] = useState('');
  const [turn, setTurn] = useState<VoiceTurn>();
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const session = useRef('');
  const revision = useRef(0);
  const closed = useRef(false);
  const capture = useRef<() => void>(() => {});
  const timer = useRef<ReturnType<typeof setInterval>>();
  const delay = useRef<ReturnType<typeof setTimeout>>();
  const current = useRef<Phase>('idle');
  const last = useRef({ text: '', id: '' });
  const lang = profile!.language;

  function transition(value: Phase) {
    current.current = value;
    setPhase(value);
  }

  function stop() {
    revision.current++;
    clearTimeout(delay.current);
    capture.current();
    capture.current = () => {};
  }

  function pause(message = '') {
    stop();
    transition('paused');
    setPartial('');
    setError(message);
  }

  function valid(rev: number) {
    return !closed.current && rev === revision.current;
  }

  function hear() {
    if (closed.current || !session.current) return;
    stop();
    const rev = revision.current;
    transition('listening');
    setError('');
    setPartial('');
    capture.current = listen(lang, {
      partial: text => { if (valid(rev)) setPartial(text); },
      final: text => { if (valid(rev)) void submit(text, true); },
      error: message => { if (valid(rev)) pause(message); },
    });
  }

  function speak(value: string, resume: boolean) {
    stop();
    const rev = revision.current;
    transition('speaking');
    const [pitch, rate] = stylesByVoice[profile!.voice] ?? stylesByVoice.jp_cool;
    const lips = articulation(value, rate, setMouth);
    const cancel = read(value, lang, pitch, rate, ok => {
      lips.stop();
      if (!valid(rev)) return;
      if (!ok) return pause('系统未能朗读。可以查看字幕，或检查设备的朗读设置。');
      if (!resume) return pause();
      // Finish playback before reopening the mic to avoid transcribing the device.
      delay.current = setTimeout(() => { if (valid(rev)) hear(); }, 350);
    }, lips.cue);
    capture.current = () => { lips.stop(); cancel(); };
  }

  async function submit(value: string, resume: boolean) {
    const text = value.trim();
    if (!text || !session.current || current.current === 'waiting') return;
    if (text.length > 1000) return pause('这段有点长，请分成两句再说。');
    stop();
    const rev = revision.current;
    transition('waiting');
    setPartial(text);
    setError('');
    if (last.current.text !== text) last.current = { text, id: Date.now() + '_' + Math.random().toString(36).slice(2) };
    try {
      const response = await api.turn(session.current, last.current.id, text, useModel);
      if (!valid(rev)) return;
      last.current = { text: '', id: '' };
      setTurn(response.turn);
      setPartial('');
      setDraft('');
      speak(response.turn.assistantReply, resume);
    } catch (e) {
      if (valid(rev)) {
        pause(errorText(e));
        setTyping(true);
        setDraft(text);
      }
    }
  }

  async function connect(withMic: boolean) {
    if (current.current !== 'idle') return;
    transition('joining');
    setError('');
    const rev = revision.current;
    try {
      const { sessionId } = await api.connect(chatId);
      if (closed.current) { await api.hangUp(sessionId); return; }
      session.current = sessionId;
      const since = Date.now();
      timer.current = setInterval(() => setSeconds(Math.floor((Date.now() - since) / 1000)), 1000);
      if (withMic && valid(rev)) hear();
      else { setTyping(!withMic); pause(); }
    } catch (e) {
      if (!closed.current) { transition('idle'); setError(errorText(e)); }
    }
  }

  async function close() {
    if (closed.current) return;
    closed.current = true;
    stop();
    clearInterval(timer.current);
    const id = session.current;
    session.current = '';
    if (id) await api.hangUp(id);
  }

  async function leave() {
    transition('leaving');
    try { await close(); }
    catch {
      setError('本机已停止通话，未能同步结束时间。可返回聊天。');
      return;
    }
    if (navigation.isFocused()) navigation.goBack();
  }

  useEffect(() => {
    closed.current = false;
    const release = () => {
      if (closed.current || current.current === 'idle') return;
      if (current.current === 'joining') { revision.current++; return; }
      pause('已暂停，回到前台后请手动继续。');
    };
    const appState = AppState.addEventListener('change', value => { if (value === 'background') release(); });
    const hide = () => { if (document.hidden) release(); };
    if (Platform.OS === 'web') document.addEventListener('visibilitychange', hide);
    return () => {
      appState.remove();
      if (Platform.OS === 'web') document.removeEventListener('visibilitychange', hide);
      void close().catch(() => {});
    };
  }, []);

  const live = phase !== 'idle' && phase !== 'joining' && phase !== 'leaving';
  const clock = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  return (
    <View style={s.root}>
      <SceneBackdrop scene={route.params.scene} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.page, { paddingTop: Math.max(18, inset.top), paddingBottom: Math.max(14, inset.bottom) }]}>
        <View style={s.bar}>
          <Text style={s.title}>语音通话</Text>
          <Text style={s.meta}>{lang} · {clock}</Text>
        </View>
        <ScrollView contentContainerStyle={s.thread} keyboardShouldPersistTaps="handled">
          <View style={s.art}><Character profile={profile!} outfit={route.params.outfit}
            mouth={mouth} mood={turn?.mood} listening={phase === 'listening'} /></View>
          <View style={s.phasePill}>
            <Text accessibilityLiveRegion="polite" style={s.phase}>{phases[phase]}</Text>
          </View>
          {!live && phase !== 'leaving' && <Text style={s.note}>
            接通后，系统会把你的话转成文字，再朗读搭档的回复。系统语音服务可能联网。Nexis 只保存对话文字，不保存录音。{useModel ? '文字会发送给当前模型。' : '当前使用离线练习回复。'}
          </Text>}
          {!!partial && <Text style={s.subtitle}>{partial}</Text>}
          {turn && !partial && <View style={s.box}>
            <Text style={s.meta}>你{turn.mood ? ' · 可能' + moods[turn.mood] : ''}</Text>
            <Text style={s.note}>{turn.userTranscript}</Text>
            {!!turn.correction && <Text style={s.correct}>建议说  {turn.correction.corrected}</Text>}
            <Text style={s.subtitle}>{turn.assistantReply}</Text>
            <Text style={s.note}>{turn.translation}</Text>
            {turn.engine === 'fallback' && <Text style={s.meta}>离线回复</Text>}
          </View>}
          {!!error && <Text style={s.problem}>{error}</Text>}
        </ScrollView>
        {live && typing && <View style={s.bar}>
          <TextInput style={s.input} placeholder="输入一句话…" placeholderTextColor={colors.inkMuted} maxLength={1000}
            value={draft} editable={phase === 'paused'} onChangeText={setDraft} />
          <Pressable disabled={!draft.trim() || phase !== 'paused'}
            style={({ pressed }) => pressed && !!draft.trim() && phase === 'paused' && pressFeedback}
            onPress={() => submit(draft, false)}>
            <Text style={s.phase}>发送</Text>
          </Pressable>
        </View>}
        {phase === 'idle' && <>
          <Pressable style={({ pressed }) => [s.primary, pressed && s.primaryPressed]} onPress={() => connect(true)}>
            <Text style={s.primaryText}>接通并说话</Text>
          </Pressable>
          <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => connect(false)}>
            <Text style={s.controlLink}>仅打字，听回复</Text>
          </Pressable>
        </>}
        {live && phase !== 'waiting' && <View style={s.bar}>
          {phase === 'paused' ? (
            <Pressable style={({ pressed }) => [s.button, pressed && pressFeedback]} onPress={() => { setTyping(false); hear(); }}>
              <Text style={s.control}>继续说话</Text>
            </Pressable>
          ) : (
            <Pressable style={({ pressed }) => [s.button, pressed && pressFeedback]} onPress={() => pause()}>
              <Text style={s.control}>{phase === 'speaking' ? '打断朗读' : '静音暂停'}</Text>
            </Pressable>
          )}
          <Pressable style={({ pressed }) => [s.button, pressed && pressFeedback]} onPress={() => { pause(); setTyping(!typing); }}>
            <Text style={s.control}>{typing ? '收起键盘' : '改用文字'}</Text>
          </Pressable>
          {!!turn && phase === 'paused' && (
            <Pressable style={({ pressed }) => [s.button, pressed && pressFeedback]} onPress={() => speak(turn.assistantReply, false)}>
              <Text style={s.control}>重听</Text>
            </Pressable>
          )}
        </View>}
        <Pressable style={({ pressed }) => [live ? s.endPill : s.backWrap, pressed && pressFeedback]}
          onPress={phase === 'leaving' ? () => navigation.goBack() : leave}>
          <Text style={live ? s.end : s.backText}>{live ? '挂断' : '返回聊天'}</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 540, paddingHorizontal: 22, gap: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontFamily: fonts.serif, fontSize: 21, fontWeight: '600', color: colors.ink },
  meta: { ...typography.caption, fontSize: 13, fontVariant: ['tabular-nums'] },
  thread: { paddingVertical: 12, alignItems: 'center', gap: 14 },
  art: { width: '62%', maxWidth: 228, aspectRatio: 0.77, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border, ...shadows.soft },
  phasePill: { backgroundColor: colors.surfaceAccent, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill },
  phase: { fontSize: 13, color: colors.primaryText, fontWeight: '600' },
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 15, gap: 8, alignSelf: 'stretch', ...shadows.soft },
  subtitle: { ...typography.quote, fontSize: 17, lineHeight: 26 },
  note: { ...typography.bodyMuted, fontSize: 14, lineHeight: 22 },
  correct: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  problem: { color: colors.danger, fontSize: 13, lineHeight: 20 },
  input: { color: colors.ink, fontSize: 15, flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, padding: 12, borderRadius: radius.md },
  button: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md },
  control: { color: colors.ink, textAlign: 'center', paddingVertical: 12, fontWeight: '500', fontSize: 14 },
  controlLink: { color: colors.primaryText, textAlign: 'center', paddingVertical: 10, fontWeight: '500', fontSize: 14 },
  primary: { backgroundColor: colors.primary, borderRadius: radius.md, padding: 14 },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  primaryText: { color: colors.inkInverse, fontWeight: '600', fontSize: 15, textAlign: 'center' },
  endPill: { backgroundColor: colors.dangerSoft, borderRadius: radius.pill, paddingVertical: 12, alignItems: 'center' },
  end: { color: colors.danger, fontSize: 15, fontWeight: '600' },
  backWrap: { paddingVertical: 10, alignItems: 'center' },
  backText: { color: colors.inkSecondary, fontSize: 14, fontWeight: '500' },
});
