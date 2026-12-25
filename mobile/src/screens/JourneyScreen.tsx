import React, { useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Character } from '../components/Character';
import { errorText } from '../services/api';
import { listen, read } from '../services/voice';
import { articulation, Mouth } from '../services/articulation';
import { useAccount } from '../services/session';
import { Trip } from '../types/chat';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Journey'>;
const tones = ['#264759', '#633e45', '#433861'];

export function JourneyScreen({ navigation, route }: Props) {
  const { api, profile } = useAccount();
  const { chatId, outfit } = route.params;
  const insets = useSafeAreaInsets();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [selected, select] = useState(-1);
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState('');
  const [hint, setHint] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [problem, setProblem] = useState('');
  const [audio, setAudio] = useState<'mic' | 'speaker'>();
  const [mouth, setMouth] = useState<Mouth>('rest');
  const [busy, setBusy] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const stop = useRef<() => void>(() => {});
  const lock = useRef(false);
  const scroll = useRef<ScrollView>(null);
  const trip = trips[selected];
  const line = trip?.lines[step];
  const total = trips.reduce((n, t) => n + t.lines.length, 0);
  const done = trips.reduce((n, t) => n + t.completed, 0);

  function quiet() {
    stop.current();
    stop.current = () => {};
    setAudio(undefined);
  }

  useEffect(() => {
    let active = true;
    setBusy(true);
    setProblem('');
    api.journey(chatId).then(data => { if (active) setTrips(data.trips); })
      .catch(e => { if (active) setProblem(errorText(e)); })
      .finally(() => { if (active) setBusy(false); });
    const sub = AppState.addEventListener('change', state => { if (state === 'background') quiet(); });
    return () => { active = false; sub.remove(); stop.current(); };
  }, [api, chatId, attempt]);

  function move(index: number, next = 0) {
    quiet();
    select(index);
    setStep(next);
    setHint(false);
    setAnswer('');
    setFeedback('');
    setProblem('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function speak(text: string) {
    quiet();
    if (audio === 'speaker') return;
    setProblem('');
    setAudio('speaker');
    const lips = articulation(text, 0.9, setMouth);
    const cancel = read(text, 'en-US', 1, 0.9, ok => {
      lips.stop();
      setAudio(undefined);
      if (!ok) setProblem('设备暂时无法朗读，仍可继续练习。');
    }, lips.cue);
    stop.current = () => { lips.stop(); cancel(); };
  }

  function record() {
    quiet();
    if (audio === 'mic') return;
    setProblem('');
    setFeedback('');
    setAudio('mic');
    stop.current = listen('en-US', {
      partial: text => setAnswer(text.slice(0, 240)),
      final: text => { setAnswer(text.slice(0, 240)); setAudio(undefined); },
      error: message => { setProblem(message); setAudio(undefined); },
    });
  }

  async function submit() {
    if (lock.current || !answer.trim() || !line) return;
    lock.current = true;
    quiet();
    setBusy(true);
    setProblem('');
    try {
      const { trips: next, exercise } = await api.journey(chatId, { trip: trip.key, step, text: answer.trim() });
      setTrips(next);
      if (exercise.matched) {
        move(selected, step + 1);
      } else {
        setHint(true);
        setFeedback(exercise.fix ? exercise.fix.corrected + '  ·  ' + exercise.fix.reason :
          '还没匹配到这句的目标表达。也可能是另一种正确说法，试试下面的例句。');
      }
    } catch (e) { setProblem(errorText(e)); }
    finally { setBusy(false); lock.current = false; }
  }

  return (
    <LinearGradient colors={[trip ? tones[selected] : '#452b45', '#171424']} style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.frame, { paddingTop: Math.max(20, insets.top), paddingBottom: insets.bottom + 12 }]}>
        <View style={s.row}>
          <Pressable hitSlop={8} disabled={busy && !!trip} onPress={() => trip ? move(-1) : navigation.goBack()}>
            <Text style={s.link}>{trip ? '← 全部旅程' : '← 聊天'}</Text>
          </Pressable>
          <Text style={s.mini}>{total ? '已练 ' + done + ' / ' + total + ' 句' : '双人旅程'}</Text>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}>
          {!trip ? <>
            <Text style={s.kicker}>N E X I S   ✦   英语同行</Text>
            <Text style={s.title}>今天，一起去哪儿？</Text>
            <Text style={s.note}>选一段故事，用三句英语决定结局。随时可以回来接着练。</Text>
            {trips.map((item, i) => (
              <Pressable key={item.key} onPress={() => move(i, item.completed)}>
                <LinearGradient colors={[tones[i], '#2c243d']} style={s.card}>
                  <View style={s.row}>
                    <Text style={s.kicker}>0{i + 1}   /   {item.card ? '已收藏纪念卡' : item.completed + ' / ' + item.lines.length}</Text>
                    <Text style={s.link}>{item.card ? '看卡片' : item.completed ? '继续' : '出发'}  ›</Text>
                  </View>
                  <Text style={s.heading}>{item.title}</Text>
                  <Text style={s.note}>{item.skill}</Text>
                  <View style={s.track}>{item.lines.map((l, n) => <View key={l.task} style={[s.bar, n < item.completed && s.filled]} />)}</View>
                </LinearGradient>
              </Pressable>
            ))}
            <Text style={s.mini}>记录练习进度和首张纪念卡，不影响亲密度。练习答案不会写入聊天或记忆本。</Text>
            {busy && <Text style={s.note}>正在翻开旅程…</Text>}
          </> : <>
            <Text style={s.kicker}>{trip.title}   ✦   {line ? (step + 1) + ' / ' + trip.lines.length : '共同回忆'}</Text>
            <View style={s.scene}>
              <View style={[s.art, !line && s.large]}>
                <Character profile={profile!} outfit={outfit} mouth={mouth} mood={line ? null : 'happy'} listening={audio === 'mic'} />
              </View>
              {line && <Text style={[s.note, { flex: 1 }]}>{trip.scenes[step]}</Text>}
            </View>
            {line ? <>
              {!!step && <Text style={s.success}>已练 {step} 句  ·  {trip.skill}</Text>}
              <View style={s.prompt}>
                <Text style={s.english}>{line.question}</Text>
                <Pressable onPress={() => speak(line.question)}><Text style={s.link}>{audio === 'speaker' ? '停止朗读' : '听搭档说'}</Text></Pressable>
              </View>
              <Text style={s.heading}>{line.task}</Text>
              <TextInput value={answer} style={s.input} onChangeText={value => { setAnswer(value); setFeedback(''); }} maxLength={240}
                placeholder="写下或说出你的回答…" placeholderTextColor="#afa6be" editable={!busy && audio !== 'mic'}
                onSubmitEditing={submit} />
              <View style={s.row}>
                <Pressable disabled={busy} onPress={record}><Text style={s.link}>{audio === 'mic' ? '停止收音' : '用英语说'}</Text></Pressable>
                <Pressable onPress={() => setHint(!hint)}><Text style={s.link}>{hint ? '收起提示' : '给我提示'}</Text></Pressable>
                <Pressable disabled={busy || !answer.trim() || audio === 'mic'} style={[s.next, (!answer.trim() || busy) && s.dim]} onPress={submit}>
                  <Text style={s.dark}>{busy ? '…' : '回应'}</Text>
                </Pressable>
              </View>
              {!!feedback && <Text accessibilityLiveRegion="polite" style={s.success}>{feedback}</Text>}
              {hint && <View style={s.prompt}>
                <Text style={s.note}>{line.tip}</Text>
                <Text style={s.english}>{line.sample}</Text>
                <Pressable onPress={() => speak(line.sample)}><Text style={s.link}>听例句</Text></Pressable>
              </View>}
              <Text style={s.mini}>系统识别可能联网。语音转成文字后，可修改再点「回应」。按目标句型匹配，不评判发音。</Text>
            </> : trip.card && <>
              <Text style={s.title}>{trip.card[0]}</Text>
              <Text style={s.english}>{trip.card[1]}</Text>
              <Text style={s.note}>{trip.card[2]}</Text>
              <Pressable onPress={() => speak(trip.card![1])}><Text style={s.link}>{audio === 'speaker' ? '停止朗读' : '听搭档读卡片'}</Text></Pressable>
              <Text style={s.success}>已存入共同回忆 · {trip.skill}</Text>
              <Pressable style={s.next} onPress={() => move(-1)}><Text style={s.dark}>挑选下一段旅程</Text></Pressable>
              <Pressable onPress={() => move(selected, 0)}><Text style={s.link}>再练三句 · 保留第一次的卡片</Text></Pressable>
            </>}
          </>}
          {!!problem && <Text accessibilityLiveRegion="polite" style={s.note}>{problem}</Text>}
          {!!problem && !trip && <Pressable onPress={() => setAttempt(n => n + 1)}><Text style={s.link}>重新加载</Text></Pressable>}
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  frame: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 20 },
  list: { gap: 14, paddingVertical: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  card: { padding: 18, borderRadius: 22, gap: 7, borderWidth: 1, borderColor: '#ffffff22' },
  kicker: { color: '#ffcbba', fontSize: 13, fontWeight: '700' },
  title: { fontSize: 26, color: '#fff4e9', fontWeight: '700' },
  heading: { color: '#fff5ee', fontSize: 19, lineHeight: 27, fontWeight: '600' },
  note: { color: '#ede2ef', fontSize: 15, lineHeight: 23 },
  mini: { color: '#c9bdce', fontSize: 13, lineHeight: 20 },
  link: { color: '#ffbdc3', fontWeight: '600', paddingVertical: 8, fontSize: 14 },
  track: { flexDirection: 'row', gap: 6, marginTop: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#ffffff29' },
  filled: { backgroundColor: '#9ce8d8' },
  scene: { flexDirection: 'row', alignItems: 'center', gap: 16, justifyContent: 'center' },
  art: { width: '38%', aspectRatio: 0.77, borderRadius: 20, overflow: 'hidden' },
  large: { width: '64%', maxWidth: 208 },
  english: { color: '#fff4eb', fontSize: 19, lineHeight: 27 },
  success: { color: '#a6e7cd', fontSize: 14, lineHeight: 22 },
  prompt: { backgroundColor: '#19162988', borderRadius: 18, padding: 15, gap: 7 },
  input: { backgroundColor: '#322a40', borderRadius: 15, padding: 15, fontSize: 16, color: 'white' },
  next: { backgroundColor: '#ffb2b7', borderRadius: 20, paddingVertical: 12, paddingHorizontal: 22 },
  dark: { color: '#35142b', fontWeight: '700', textAlign: 'center' },
  dim: { opacity: 0.45 },
});
