import React, { useEffect, useRef, useState } from 'react';
import { AppState, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AlbumPanel, CardDetail, CareerPanel, Filter, Pane, RelationshipPanel, Shortcuts } from '../components/Collection';
import { TodayLink, LifePanel } from '../components/LifePanel';
import { Character } from '../components/Character';
import { errorText } from '../services/api';
import { listen, read } from '../services/voice';
import { articulation, Mouth } from '../services/articulation';
import { useAccount } from '../services/session';
import { DateList, GrowthHeader, HisStory, Section, Story, StudyPanel } from '../components/GrowthPanels';
import { ShareCardModal } from '../components/ShareCardModal';
import { AppleButton, SegmentedControl } from '../components/AppleButton';
import { MetricStrip } from '../components/MetricStrip';
import { SculptedDock } from '../components/SculptedDock';
import { journeyCovers } from '../theme/assets';
import { applePress, colors, fonts, plainPress, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { Growth, ShareCard, StoryAction, SceneKey, Trip } from '../types/chat';
import { LanguageOption } from '../types/customization';
import { RootStackParamList } from '../types/navigation';

type Props = NativeStackScreenProps<RootStackParamList, 'Journey'>;
const cardTones = [colors.surface, colors.surfaceSubtle, colors.surfaceAccent];
const langLabels: Record<LanguageOption, string> = { 'en-US': '英语', 'ja-JP': '日语', 'ko-KR': '韩语' };
const editionMeta: Record<LanguageOption, { title: string; subtitle: string }> = {
  'en-US': { title: 'English Edition', subtitle: '海风慢车、雨天咖啡馆与屋顶星夜' },
  'ja-JP': { title: '日本語ノート', subtitle: '镰仓电车、京都抹茶与夏日花火' },
  'ko-KR': { title: '한국어 노트', subtitle: '弘大转角咖啡、汉江晚风与深夜电影' },
};

function localDay() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function JourneyScreen({ navigation, route }: Props) {
  const { api, profile, setHeartsBalance } = useAccount();
  const { chatId, outfit } = route.params;
  const insets = useSafeAreaInsets();
  const [studyLang, setStudyLang] = useState<LanguageOption>(profile?.language || 'en-US');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [growth, setGrowth] = useState<Growth>();
  const [section, setSection] = useState<Section>('他的成长');
  const [pane, setPane] = useState<Pane | undefined>(route.params.today ? '他的今天' : undefined);
  const [filter, setFilter] = useState<Filter>('全部');
  const [cardId, setCardId] = useState('');
  const card = growth?.cards.find(c => c.id === cardId && c.unlocked);
  const [dateKey, setDateKey] = useState<SceneKey>();
  const [shareCard, setShareCard] = useState<ShareCard | null>(null);
  const [notice, setNotice] = useState('');
  const date = growth?.dates.find(d => d.key === dateKey);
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
  const activeLang: LanguageOption = trip?.lang || studyLang;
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
    api.journey(chatId, { language: studyLang })
      .then(data => { if (active) { setTrips(data.trips); setGrowth(data.growth); } })
      .catch(e => { if (active) setProblem(errorText(e)); })
      .finally(() => { if (active) setBusy(false); });
    const sub = AppState.addEventListener('change', state => { if (state === 'background') quiet(); });
    return () => { active = false; sub.remove(); stop.current(); };
  }, [api, chatId, attempt, studyLang]);

  useEffect(() => {
    if (!growth) return;
    const check = () => {
      if (growth.day !== localDay() && !lock.current && !busy) setAttempt(n => n + 1);
    };
    const timer = setInterval(check, 60000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [growth, busy]);

  function move(index: number, next = 0) {
    quiet();
    setDateKey(undefined);
    setNotice('');
    select(index);
    setStep(next);
    setHint(false);
    setAnswer('');
    setFeedback('');
    setProblem('');
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function show(next?: Pane, id = '') {
    move(-1);
    setPane(next);
    setCardId(id);
    if (!next) setFilter('全部');
  }

  function back() {
    if (card) show(pane);
    else if (pane) show();
    else if (trip || date) move(-1);
    else navigation.goBack();
  }

  function change(next: Section) {
    move(-1);
    setSection(next);
  }

  function switchLanguage(nextLang: LanguageOption) {
    if (nextLang === studyLang) return;
    move(-1);
    setStudyLang(nextLang);
  }

  async function act(action: StoryAction) {
    if (lock.current || !growth) return;
    lock.current = true;
    quiet();
    setBusy(true);
    setNotice('');
    setProblem('');
    try {
      const data = await api.journey(chatId, { ...action, hero: growth.hero.code, language: studyLang });
      setTrips(data.trips);
      setGrowth(data.growth);
      setHeartsBalance(data.hearts);
      if (action.action === 'letter') {
        setNotice(data.growth.life.ending ? '终章已存入共同回忆' : '回信已送达');
      } else if (action.action === 'career') {
        setCardId('career-' + action.stage);
        setNotice('职业剧情卡已入册 · 关系 +1');
      } else if (action.action === 'accept') {
        setCardId('love-4');
        setNotice('告白已收录 · ' + data.growth.relationship.stage);
      } else if (action.action === 'accompany') {
        setNotice(growth.hero.traits[action.option].name + ' +1 · 今天的选择已保存（+20 心意）');
      } else if (action.action === 'theme') {
        setNotice(action.scene ? '聊天和语音通话已换上新场景。' : '已恢复默认场景。');
      }
      const secret = data.growth.life.secrets.find((item, i) => item.event && !growth.life.secrets[i].event);
      if (secret) setNotice('解锁隐藏事件 · ' + secret.event!.split('｜')[0] + '，可在他的今天重温');
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (e) { setProblem(errorText(e)); }
    finally { setBusy(false); lock.current = false; }
  }

  function speak(text: string, langOverride?: LanguageOption) {
    quiet();
    if (audio === 'speaker') return;
    setProblem('');
    setAudio('speaker');
    const ttsLang = langOverride || activeLang;
    const lips = articulation(text, 0.9, setMouth);
    const cancel = read(text, ttsLang, 1, 0.9, ok => {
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
    stop.current = listen(activeLang, {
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
      const { trips: next, exercise, growth: progress, hearts } = await api.journey(chatId, {
        trip: trip.key, step, text: answer.trim(), language: studyLang,
      });
      setTrips(next);
      setGrowth(progress);
      setHeartsBalance(hearts);
      if (exercise.matched) {
        if (section === '外语进度') {
          move(-1);
          setNotice(exercise.reviewed ? '复习通过，已记录这一轮（+15）。' :
            exercise.first ? '新表达已通过，明天再来复习吧（+15）。' : '练习通过，本次不重复计入复习轮次。');
        } else move(selected, step + 1);
      } else {
        setHint(true);
        setFeedback(exercise.fix ? exercise.fix.corrected + ' · ' + exercise.fix.reason :
          '还没匹配到这句的目标表达。也可能是另一种正确说法，试试下面的例句。');
      }
    } catch (e) { setProblem(errorText(e)); }
    finally { setBusy(false); lock.current = false; }
  }

  async function openShare(kind: ShareCard['kind'], refId?: string) {
    try {
      const card = await api.shareCard(kind, refId);
      setHeartsBalance(card.hearts);
      setShareCard(card);
    } catch (e) {
      setProblem(errorText(e));
    }
  }

  const showLangSwitcher = !pane && !trip && !date && (section === '双人旅程' || section === '外语进度');

  const controls = { act, busy, speak: (text: string) => speak(text, 'en-US'), playing: audio === 'speaker', open: (id: string) => show(pane, id) };
  const backLabel = card ? '‹ ' + pane : pane ? '‹ 他的成长' : date ? '‹ 专属约会' :
    trip ? (section === '外语进度' ? '‹ 外语进度' : '‹ 全部旅程') : '‹ 聊天';
  return (
    <View style={s.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[s.frame, { paddingTop: Math.max(18, insets.top), paddingBottom: insets.bottom + 12 }]}>
        <View style={s.row}>
          <Pressable hitSlop={8} disabled={busy && !!growth} style={({ pressed }) => pressed && plainPress} onPress={back}>
            <Text style={s.link}>{backLabel}</Text>
          </Pressable>
          <Text style={s.mini}>{pane ? (card ? '剧情卡' : pane) : total ? '已通过 ' + done + ' / ' + total + ' 句' : '双人旅程'}</Text>
        </View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}>
          {!!notice && <Text accessibilityLiveRegion="polite" style={s.success}>{notice}</Text>}
          {pane && growth ? <>
            {card ? <CardDetail {...controls} growth={growth} card={card} /> :
              pane === '他的今天' ? <LifePanel {...controls} growth={growth} quiet={quiet} /> :
              pane === '事业' ? <CareerPanel {...controls} growth={growth} /> :
              pane === '关系' ? <RelationshipPanel {...controls} growth={growth} /> :
              <AlbumPanel growth={growth} open={controls.open} filter={filter} setFilter={setFilter} />}
          </> : date && growth ? <>
            <Story scene={date} active={date.key === growth.scene} busy={busy}
              playing={audio === 'speaker'} speak={text => speak(text, 'en-US')} act={act}
              onShare={(kind, refId) => void openShare(kind, refId)}>
              <View style={s.miniPortrait}>
                <Character profile={profile!} outfit={outfit} mouth={mouth} mood="happy" />
              </View>
            </Story>
            {!!date.card && (
              <AppleButton title="查看约会地图" variant="filled" size="md" fullWidth onPress={() => move(-1)} />
            )}
          </> : !trip ? <>
            {growth && <GrowthHeader growth={growth} section={section} change={change} />}
            {showLangSwitcher && (
              <SegmentedControl<LanguageOption>
                value={studyLang}
                onChange={switchLanguage}
                options={(['en-US', 'ja-JP', 'ko-KR'] as LanguageOption[]).map(lang => {
                  const stat = growth?.languagesSummary?.[lang];
                  return {
                    value: lang,
                    label: `${langLabels[lang]}${stat ? ` ${stat.practiced}/${stat.total}` : ''}`,
                    badge: stat?.due ? `待复习 ${stat.due}` : undefined,
                  };
                })}
              />
            )}
            {growth && section === '他的成长' && (
              <MetricStrip
                items={[
                  { value: growth.hero.traits.reduce((n, t) => n + t.score, 0), label: '成长点' },
                  { value: `${growth.cards.filter(c => c.unlocked).length}/${growth.cards.length}`, label: '剧情卡' },
                  { value: growth.rows.filter(r => r.passed).length, label: '已练句' },
                  { value: `${growth.dates.filter(d => d.unlocked).length}/${growth.dates.length}`, label: '约会地' },
                ]}
              />
            )}
            {growth && section === '他的成长' && <TodayLink life={growth.life} open={() => show('他的今天')} />}
            {growth && section === '他的成长' && <Shortcuts growth={growth} show={show} />}
            {growth && section === '他的成长' && <HisStory growth={growth} act={act} busy={busy}
              playing={audio === 'speaker'} speak={text => speak(text, 'en-US')} dates={() => change('专属约会')}
              onShare={(kind, refId) => void openShare(kind, refId)}>
              <View style={s.heroPortrait}>
                <Character profile={profile!} outfit={outfit} mouth={mouth} mood={growth.hero.reply ? 'happy' : null} />
              </View>
            </HisStory>}
            {growth && section === '外语进度' && (
              <StudyPanel growth={growth} trips={trips} start={move} onWeeklyShare={() => void openShare('weekly')} />
            )}
            {growth && section === '专属约会' && <DateList growth={growth} open={key => { move(-1); setDateKey(key); }} />}
            {growth && section === '双人旅程' && <>
              <View style={s.editionCover}>
                <Image source={journeyCovers[studyLang]} resizeMode="cover" accessible={false} style={s.editionImg} />
                <LinearGradient colors={['rgba(31,28,26,0.04)', 'rgba(31,28,26,0.68)']} style={s.editionShade}>
                  <Text style={s.editionTitle}>{editionMeta[studyLang].title}</Text>
                  <Text style={s.editionSubtitle}>{editionMeta[studyLang].subtitle}</Text>
                </LinearGradient>
              </View>
              <Text style={s.note}>
                选一段{langLabels[studyLang]}故事，用三句话决定结局。每句首次通过奖励 +15
                {studyLang !== 'en-US' ? '，支持原生文字或罗马音输入。' : '。'}
              </Text>
              {trips.map((item, i) => (
                <Pressable key={item.key} onPress={() => move(i, item.completed)}
                  style={({ pressed }) => pressed && pressFeedback}>
                  <View style={[s.card, { backgroundColor: cardTones[i % cardTones.length] }]}>
                    <View style={s.row}>
                      <Text style={s.kicker}>0{i + 1} / {item.card ? '已收藏纪念卡' : item.completed + ' / ' + item.lines.length}</Text>
                      <Text style={s.link}>{item.card ? '看卡片' : item.completed ? '继续' : '出发'} ›</Text>
                    </View>
                    <Text style={s.heading}>{item.title}</Text>
                    <Text style={s.note}>{item.skill}</Text>
                    <View style={s.track}>{item.lines.map((l, n) => <View key={l.task} style={[s.bar, n < item.completed && s.filled]} />)}</View>
                  </View>
                </Pressable>
              ))}
              <Text style={s.mini}>记录练习进度和首张纪念卡，不影响默契度。练习答案不会写入聊天或记忆本。</Text>
            </>}
            {busy && <Text style={s.note}>正在加载旅程…</Text>}
          </> : <>
            <Text style={s.kicker}>{trip.title} · {line ? (step + 1) + ' / ' + trip.lines.length : '共同回忆'}</Text>
            <View style={s.scene}>
              <View style={[s.art, !line && s.large]}>
                <Character profile={profile!} outfit={outfit} mouth={mouth} mood={line ? null : 'happy'} listening={audio === 'mic'} />
              </View>
              {line && <Text style={[s.note, { flex: 1 }]}>{trip.scenes[step]}</Text>}
            </View>
            {line ? <>
              {!!step && <Text style={s.success}>已练 {step} 句 · {trip.skill}</Text>}
              <View style={s.prompt}>
                <Text style={s.english}>{line.question}</Text>
                <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => speak(line.question)}>
                  <Text style={s.link}>{audio === 'speaker' ? '停止朗读' : '听搭档说'}</Text>
                </Pressable>
              </View>
              <Text style={s.heading}>{line.task}</Text>
              <TextInput value={answer} style={s.input} onChangeText={value => { setAnswer(value); setFeedback(''); }} maxLength={240}
                placeholder={`写下或说出你的${langLabels[activeLang]}回答…`} placeholderTextColor={colors.inkMuted} editable={!busy && audio !== 'mic'}
                onSubmitEditing={submit} />
              <View style={s.row}>
                <Pressable disabled={busy} style={({ pressed }) => pressed && !busy && pressFeedback} onPress={record}>
                  <Text style={s.link}>{audio === 'mic' ? '停止收音' : `用${langLabels[activeLang]}说`}</Text>
                </Pressable>
                <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => setHint(!hint)}>
                  <Text style={s.link}>{hint ? '收起提示' : '给我提示'}</Text>
                </Pressable>
                <AppleButton
                  disabled={busy || !answer.trim() || audio === 'mic'}
                  variant="filled"
                  size="sm"
                  title={busy ? '…' : '回应'}
                  onPress={submit}
                />
              </View>
              {!!feedback && <Text accessibilityLiveRegion="polite" style={s.accentFeedback}>{feedback}</Text>}
              {hint && <View style={s.prompt}>
                <Text style={s.note}>{line.tip}</Text>
                <Text style={s.english}>{line.sample}</Text>
                <Pressable style={({ pressed }) => pressed && plainPress} onPress={() => speak(line.sample)}>
                  <Text style={s.link}>听例句</Text>
                </Pressable>
              </View>}
              <Text style={s.mini}>系统识别可能联网。语音转成文字后，可修改再点「回应」。按目标句型匹配，不评判发音。</Text>
            </> : trip.card && <>
              <Text style={s.title}>{trip.card[0]}</Text>
              <Text style={s.english}>{trip.card[1]}</Text>
              <Text style={s.note}>{trip.card[2]}</Text>
              <View style={s.row}>
                <Pressable style={({ pressed }) => pressed && plainPress} onPress={() => speak(trip.card![1])}>
                  <Text style={s.link}>{audio === 'speaker' ? '停止朗读' : '听搭档读卡片'}</Text>
                </Pressable>
                <Pressable style={({ pressed }) => pressed && plainPress} onPress={() => void openShare('trip', trip.key)}>
                  <Text style={s.success}>分享纪念卡 (+10)</Text>
                </Pressable>
              </View>
              <Text style={s.success}>已存入共同回忆 · {trip.skill}</Text>
              <AppleButton title="去看专属约会" variant="filled" size="md" fullWidth onPress={() => change('专属约会')} />
              <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => move(-1)}>
                <Text style={s.link}>挑选下一段旅程</Text>
              </Pressable>
              <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => move(selected, 0)}>
                <Text style={s.link}>再练三句 · 保留第一次的卡片</Text>
              </Pressable>
            </>}
          </>}
          {!!problem && <Text accessibilityLiveRegion="polite" style={s.errorText}>{problem}</Text>}
          {!!problem && !trip && <Pressable style={({ pressed }) => pressed && pressFeedback} onPress={() => setAttempt(n => n + 1)}>
            <Text style={s.link}>重新加载</Text>
          </Pressable>}
        </ScrollView>
      </KeyboardAvoidingView>
      {!pane && !trip && !date && (
        <SculptedDock
          active="journey"
          onNavigate={key => {
            if (key === 'chat') navigation.goBack();
            else if (key === 'wardrobe') navigation.navigate('Wardrobe');
            else if (key === 'vip') navigation.navigate('Subscription');
          }}
        />
      )}
      <ShareCardModal card={shareCard} onClose={() => setShareCard(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  frame: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 580, paddingHorizontal: 18 },
  list: { gap: 14, paddingVertical: 14, paddingBottom: 108, paddingRight: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  miniPortrait: { width: 64, height: 78, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.portraitBg },
  heroPortrait: { width: '38%', aspectRatio: 0.77, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.portraitBg },
  langTabs: { flexDirection: 'row', gap: 8 },
  langTab: { flex: 1, backgroundColor: colors.surfaceMuted, borderRadius: radius.md, paddingVertical: 9, alignItems: 'center', gap: 2 },
  langTabActive: { backgroundColor: colors.primary },
  langTabText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  langTabTextActive: { color: colors.inkInverse },
  dueDot: { color: colors.accentText, fontSize: 10, fontWeight: '600' },
  dueDotActive: { color: colors.primarySoft },
  editionCover: { width: '100%', aspectRatio: 2.1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  editionImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  editionShade: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 18, paddingVertical: 15, gap: 3 },
  editionTitle: { fontFamily: fonts.serif, color: colors.inkInverse, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: 0.4 },
  editionSubtitle: { color: colors.inkInverseMuted, fontSize: 12.5, lineHeight: 18 },
  card: { padding: 18, borderRadius: radius.lg, gap: 6, borderWidth: 1, borderColor: colors.border, ...shadows.soft },
  kicker: { ...typography.overline, fontVariant: ['tabular-nums'] },
  title: { ...typography.display },
  heading: { fontFamily: fonts.serif, color: colors.ink, fontSize: 19, lineHeight: 26, fontWeight: '600' },
  note: { ...typography.bodyMuted, fontSize: 14, lineHeight: 22 },
  mini: { ...typography.caption, lineHeight: 19 },
  link: { color: colors.primaryText, fontWeight: '600', paddingVertical: 6, fontSize: 14 },
  track: { flexDirection: 'row', gap: 6, marginTop: 6 },
  bar: { flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.border },
  filled: { backgroundColor: colors.primary },
  scene: { flexDirection: 'row', alignItems: 'center', gap: 16, justifyContent: 'center' },
  art: { width: '38%', aspectRatio: 0.77, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.portraitBg, borderWidth: 1, borderColor: colors.border },
  large: { width: '62%', maxWidth: 208 },
  english: { ...typography.quote, fontSize: 18, lineHeight: 27 },
  success: { color: colors.primaryText, fontSize: 13, lineHeight: 21, fontWeight: '600' },
  accentFeedback: { color: colors.accentText, fontSize: 13, lineHeight: 21, fontWeight: '500' },
  errorText: { color: colors.danger, fontSize: 13, lineHeight: 20 },
  prompt: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 15, gap: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, padding: 14, fontSize: 15, color: colors.ink },
  next: { backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, paddingHorizontal: 22 },
  nextPressed: { backgroundColor: colors.primaryPressed },
  nextText: { color: colors.inkInverse, fontWeight: '600', fontSize: 14, textAlign: 'center' },
  dim: { opacity: 0.45 },
});
