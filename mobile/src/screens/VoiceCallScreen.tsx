import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WordHints } from '../components/WordBook';
import { AppleButton } from '../components/AppleButton';
import { Character } from '../components/Character';
import { SceneBackdrop } from '../components/Scenery';
import { useAccount } from '../services/session';
import { articulation, Mouth } from '../services/articulation';
import { listen, read } from '../services/voice';
import { errorText } from '../services/api';
import { applePress, colors, fonts, radius, shadows, typography } from '../theme/theme';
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
const waveBase = [12, 22, 28, 20, 14];

export function VoiceCallScreen({ route, navigation }: Props) {
  const { api, profile } = useAccount();
  const { chatId, useModel } = route.params;
  const inset = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('idle');
  const [mouth, setMouth] = useState<Mouth>('rest');
  const [partial, setPartial] = useState('');
  const [saved, setSaved] = useState<string[]>([]);
  const [autoWords, setAutoWords] = useState(true);
  const [saving, setSaving] = useState(false);
  const [wordError, setWordError] = useState('');
  const thread = useRef<ScrollView>(null);
  const [turn, setTurn] = useState<VoiceTurn>();
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  const session = useRef('');
  const revision = useRef(0);
  const closed = useRef(false);
  const capture = useRef<() => void>(() => {});
  const timer = useRef<ReturnType<typeof setInterval>>();
  const delay = useRef<ReturnType<typeof setTimeout>>();
  const current = useRef<Phase>('idle');
  const last = useRef({ text: '', id: '' });
  const lang = profile!.language;

  // Choreographed Apple FaceTime / Siri entrance & aura animations.
  const enterFade = useRef(new Animated.Value(0)).current;
  const portraitScale = useRef(new Animated.Value(1.06)).current;
  const sheetY = useRef(new Animated.Value(44)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const bars = useRef(waveBase.map(() => new Animated.Value(0.35))).current;

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(on => {
      if (!live) return;
      setReduceMotion(on);
      if (on) {
        enterFade.setValue(1);
        portraitScale.setValue(1);
        sheetY.setValue(0);
      } else {
        Animated.parallel([
          Animated.timing(enterFade, { toValue: 1, duration: 360, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(portraitScale, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }),
          Animated.spring(sheetY, { toValue: 0, damping: 22, stiffness: 190, useNativeDriver: Platform.OS !== 'web' }),
        ]).start();
      }
    });
    return () => { live = false; };
  }, [enterFade, portraitScale, sheetY]);

  const voicing = phase === 'listening' || phase === 'speaking';
  const thinking = phase === 'joining' || phase === 'waiting';

  useEffect(() => {
    if (reduceMotion || !voicing) {
      ring1.stopAnimation();
      ring2.stopAnimation();
      ring1.setValue(0);
      ring2.setValue(0);
      return;
    }
    const pulse = (val: Animated.Value, wait: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(wait),
          Animated.timing(val, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: Platform.OS !== 'web' }),
        ]),
      );
    const a1 = pulse(ring1, 0);
    const a2 = pulse(ring2, 680);
    a1.start();
    a2.start();
    return () => { a1.stop(); a2.stop(); };
  }, [voicing, reduceMotion, ring1, ring2]);

  useEffect(() => {
    if (reduceMotion) {
      bars.forEach(b => b.setValue(voicing ? 0.72 : 0.32));
      return;
    }
    if (voicing) {
      const loops = bars.map((bar, idx) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(idx * 90),
            Animated.timing(bar, { toValue: 1, duration: 300 + idx * 55, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
            Animated.timing(bar, { toValue: 0.3, duration: 320 + (4 - idx) * 40, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
          ]),
        ),
      );
      loops.forEach(l => l.start());
      return () => loops.forEach(l => l.stop());
    }
    if (thinking) {
      const loops = bars.map((bar, idx) =>
        Animated.loop(
          Animated.sequence([
            Animated.delay(idx * 110),
            Animated.timing(bar, { toValue: 0.65, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
            Animated.timing(bar, { toValue: 0.28, duration: 480, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
          ]),
        ),
      );
      loops.forEach(l => l.start());
      return () => loops.forEach(l => l.stop());
    }
    bars.forEach(b => {
      Animated.timing(b, { toValue: 0.26, duration: 220, useNativeDriver: false }).start();
    });
  }, [voicing, thinking, reduceMotion, bars]);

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

  async function saveWord(key: string) {
    const source = turn?.words?.find(word => word.key === key);
    if (!source || saving) return;
    setSaving(true);
    setWordError('');
    try {
      setSaved((await api.saveWord(chatId, source.messageId, key)).saved);
    } catch (e) {
      setWordError(errorText(e));
    } finally {
      setSaving(false);
    }
  }

  async function connect(withMic: boolean) {
    if (current.current !== 'idle') return;
    transition('joining');
    setError('');
    const rev = revision.current;
    try {
      const { sessionId, saved, autoWords } = await api.connect(chatId);
      if (closed.current) { await api.hangUp(sessionId); return; }
      setAutoWords(autoWords !== false);
      setSaved(saved || []);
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

  function exitSmooth() {
    if (!navigation.isFocused()) return;
    if (reduceMotion) {
      navigation.goBack();
      return;
    }
    Animated.timing(enterFade, { toValue: 0, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      navigation.goBack();
    });
  }

  async function leave() {
    transition('leaving');
    try { await close(); }
    catch {
      setError('本机已停止通话，未能同步结束时间。可返回聊天。');
      return;
    }
    exitSmooth();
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
    <Animated.View style={[s.root, { opacity: enterFade }]}>
      <SceneBackdrop scene={route.params.scene} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex}>
        <View style={[s.header, { paddingTop: Math.max(18, inset.top + 8) }]}>
          <Pressable
            accessibilityLabel="返回聊天"
            hitSlop={8}
            style={({ pressed }) => [s.frostedBtn, pressed && applePress]}
            onPress={phase === 'leaving' ? exitSmooth : leave}
          >
            <Text style={s.frostedBtnText}>‹</Text>
          </Pressable>
          <View style={s.headerCenter}>
            <Text style={s.title}>语音通话</Text>
            <Text style={s.meta}>{lang} · {clock}</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView ref={thread} onContentSizeChange={() => {
          if (turn && !partial) thread.current?.scrollToEnd({ animated: false });
        }} contentContainerStyle={s.thread} keyboardShouldPersistTaps="handled">
          <View style={turn ? s.mini : s.auraStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                s.auraRing, turn && s.mini,
                {
                  opacity: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
                  transform: [{ scale: ring1.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.24] }) }],
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                s.auraRing, turn && s.mini,
                {
                  opacity: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.34, 0] }),
                  transform: [{ scale: ring2.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.24] }) }],
                },
              ]}
            />
            <Animated.View style={[s.art, turn && s.mini, { transform: [{ scale: portraitScale }] }]}>
              <Character profile={profile!} outfit={route.params.outfit} mouth={mouth} mood={turn?.mood} listening={phase === 'listening'} />
            </Animated.View>
          </View>

          <View style={[s.statusCluster, turn && { flexDirection: 'row' }]}>
            <View style={[s.phasePill, voicing && s.phasePillActive]}>
              <Text accessibilityLiveRegion="polite" style={[s.phase, voicing && s.phaseActive]}>
                {phases[phase]}
              </Text>
            </View>
            <View style={s.waveform}>
              {bars.map((bar, idx) => (
                <Animated.View
                  key={idx}
                  style={[
                    s.waveBar,
                    {
                      height: bar.interpolate({ inputRange: [0, 1], outputRange: [4, waveBase[idx]] }),
                      opacity: bar.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }),
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          {!live && phase !== 'leaving' && (
            <Text style={s.note}>
              接通后，系统会把你的话转成文字，再朗读搭档的回复。系统语音服务可能联网。Nexis 只保存对话文字，不保存录音。{useModel ? '文字会发送给当前模型。' : '当前使用离线练习回复。'}
            </Text>
          )}
          {!!partial && <Text style={s.subtitle}>{partial}</Text>}
          {turn && !partial && (
            <View style={s.box}>
              <Text style={s.meta}>你{turn.mood ? ' · 可能' + moods[turn.mood] : ''}</Text>
              <Text style={s.note}>{turn.userTranscript}</Text>
              {!!turn.correction && <Text style={s.correct}>建议说  {turn.correction.corrected}</Text>}
              <Text style={s.subtitle}>{turn.assistantReply}</Text>
              <Text style={s.note}>{turn.translation}</Text>
              <WordHints key={turn.turnId} compact={!autoWords} words={turn.words || []} saved={saved} busy={saving}
                save={word => saveWord(word.key)} />
              {!!wordError && <Text style={s.problem}>{wordError}</Text>}
              {turn.engine === 'fallback' && <Text style={s.meta}>离线回复</Text>}
            </View>
          )}
          {!!error && <Text style={s.problem}>{error}</Text>}
        </ScrollView>

        <Animated.View
          style={[
            s.controlSheet,
            {
              paddingBottom: Math.max(18, inset.bottom + 12),
              transform: [{ translateY: sheetY }],
            },
          ]}
        >
          {live && typing && (
            <View style={s.inputRow}>
              <TextInput
                style={s.input}
                placeholder="输入一句话…"
                placeholderTextColor={colors.inkMuted}
                maxLength={1000}
                value={draft}
                editable={phase === 'paused'}
                onChangeText={setDraft}
              />
              <Pressable
                disabled={!draft.trim() || phase !== 'paused'}
                style={({ pressed }) => [s.sendBtn, (!draft.trim() || phase !== 'paused') && s.sendDisabled, pressed && !!draft.trim() && applePress]}
                onPress={() => submit(draft, false)}
              >
                <Text style={s.sendText}>发送</Text>
              </Pressable>
            </View>
          )}

          {phase === 'idle' && (
            <View style={s.stack}>
              <AppleButton title="接通并说话" variant="filled" size="lg" fullWidth onPress={() => connect(true)} />
              <AppleButton title="仅打字，听回复" variant="tinted" size="md" fullWidth onPress={() => connect(false)} />
            </View>
          )}

          {live && phase !== 'waiting' && (
            <View style={s.row}>
              {phase === 'paused' ? (
                <AppleButton title="继续说话" variant="filled" size="md" style={{ flex: 1 }} onPress={() => { setTyping(false); hear(); }} />
              ) : (
                <AppleButton title={phase === 'speaking' ? '打断朗读' : '静音暂停'} variant="gray" size="md" style={{ flex: 1 }} onPress={() => pause()} />
              )}
              <AppleButton title={typing ? '收起键盘' : '改用文字'} variant="gray" size="md" style={{ flex: 1 }} onPress={() => { pause(); setTyping(!typing); }} />
              {!!turn && phase === 'paused' && (
                <AppleButton title="重听" variant="tinted" size="md" style={{ flex: 1 }} onPress={() => speak(turn.assistantReply, false)} />
              )}
            </View>
          )}

          <AppleButton
            title={live ? '挂断' : '返回聊天'}
            variant={live ? 'destructive' : 'plain'}
            size={live ? 'lg' : 'md'}
            fullWidth={live}
            onPress={phase === 'leaving' ? exitSmooth : leave}
          />
        </Animated.View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 6 },
  frostedBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  frostedBtnText: { color: colors.ink, fontSize: 22, lineHeight: 24, marginTop: -2 },
  headerCenter: { alignItems: 'center', gap: 1 },
  title: { fontFamily: fonts.serif, fontSize: 19, fontWeight: '600', color: colors.ink },
  meta: { ...typography.caption, fontSize: 12, fontVariant: ['tabular-nums'] },
  thread: { paddingVertical: 14, paddingHorizontal: 22, alignItems: 'center', gap: 14 },
  mini: { width: 86, height: 110, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  auraStage: { position: 'relative', width: 240, height: 300, alignItems: 'center', justifyContent: 'center' },
  auraRing: {
    position: 'absolute',
    width: 228,
    height: 288,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: 'rgba(181, 86, 117, 0.36)',
  },
  art: {
    width: 216,
    height: 276,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.portraitBg,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.9)',
    ...shadows.card,
  },
  statusCluster: { alignItems: 'center', gap: 10 },
  phasePill: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 15, paddingVertical: 6, borderRadius: radius.pill },
  phasePillActive: { backgroundColor: colors.primarySoft },
  phase: { fontSize: 13, color: colors.inkSecondary, fontWeight: '600' },
  phaseActive: { color: colors.primaryText },
  waveform: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 32 },
  waveBar: { width: 4, borderRadius: 999, backgroundColor: colors.primary },
  box: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: radius.xl,
    padding: 16,
    gap: 8,
    alignSelf: 'stretch',
    ...shadows.soft,
  },
  subtitle: { ...typography.quote, fontSize: 17, lineHeight: 26 },
  note: { ...typography.bodyMuted, fontSize: 13.5, lineHeight: 21, textAlign: 'center' },
  correct: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  problem: { color: colors.danger, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  controlSheet: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 10,
    ...shadows.sheet,
  },
  stack: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    color: colors.ink,
    fontSize: 15,
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radius.pill,
  },
  sendBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 11 },
  sendDisabled: { opacity: 0.4 },
  sendText: { color: colors.inkInverse, fontSize: 14, fontWeight: '600' },
});
