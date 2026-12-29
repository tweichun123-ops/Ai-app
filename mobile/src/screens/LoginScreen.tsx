import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AppleButton, SegmentedControl } from '../components/AppleButton';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { read } from '../services/voice';
import { applePress, colors, fonts, plainPress, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { AvatarTemplate, defaultProfile, LanguageOption } from '../types/customization';
import { ApiError, errorText, guestLogin, login, sendCode, trackPublic } from '../services/api';
import { getOrCreateAnonymousId, readLandingAttribution } from '../services/persist';
import { useSession } from '../services/session';

const showcase: { key: AvatarTemplate; label: string; tag: string }[] = [
  { key: 'kr_college', label: '韩系大学生', tag: '天台放映社' },
  { key: 'jp_senior', label: '日系温柔学长', tag: '冲洗中的夏天' },
  { key: 'us_executive', label: '欧美商务精英', tag: '空白星期六' },
  { key: 'sunny_athlete', label: '阳光运动型', tag: '慢跑地图' },
  { key: 'artistic_musician', label: '艺术系音乐人', tag: '留白四小节' },
  { key: 'gentle_researcher', label: '理工温柔研究员', tag: '星图以外' },
];

const teasers: Record<LanguageOption, { label: string; line: string; zh: string }> = {
  'en-US': {
    label: '英语',
    line: 'I saved two seats for us. Ready to practice a little today?',
    zh: '我留好了两个位置。今天一起轻松练一句吧？',
  },
  'ja-JP': {
    label: '日语',
    line: 'ねえ、今日は鎌倉の海を見に行かない？',
    zh: '今天有空的话，要不要一起去镰仓看海？',
  },
  'ko-KR': {
    label: '韩语',
    line: '오늘 한강에서 라면 먹을래? 내가 기다릴게.',
    zh: '傍晚一起去汉江边吹吹风、吃碗拉面吗？',
  },
};

export function LoginScreen() {
  const { signIn, expired } = useSession();
  const [anonymousId] = useState(getOrCreateAnonymousId);
  const [attrib] = useState(readLandingAttribution);
  const landing = useRef<Promise<unknown> | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<AvatarTemplate>(attrib.hero || 'kr_college');
  const [selectedLang, setSelectedLang] = useState<LanguageOption>(attrib.language || 'ja-JP');
  const [playing, setPlaying] = useState(false);
  const stopVoice = useRef<() => void>(() => {});
  const reduceMotion = useRef(false);
  const didMountCard = useRef(false);
  const cardOpacity = useRef(new Animated.Value(1)).current;
  const cardScale = useRef(new Animated.Value(1)).current;
  const waveBars = useRef([0.5, 1, 0.78, 0.42].map(v => new Animated.Value(v))).current;
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [inviteCode, setInviteCode] = useState(attrib.inviteCode || '');
  const [showInvite, setShowInvite] = useState(Boolean(attrib.inviteCode));
  const [showPhoneLogin, setShowPhoneLogin] = useState(Boolean(expired));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState(expired ? '登录已过期，请重新登录' : '');

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(val => {
      if (active) reduceMotion.current = Boolean(val);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', val => {
      reduceMotion.current = Boolean(val);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (!didMountCard.current) {
      didMountCard.current = true;
      return;
    }
    if (reduceMotion.current) {
      cardOpacity.setValue(1);
      cardScale.setValue(1);
      return;
    }
    cardOpacity.setValue(0.72);
    cardScale.setValue(0.985);
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(cardScale, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [selectedTemplate, selectedLang, cardOpacity, cardScale]);

  useEffect(() => {
    const resting = [0.5, 1, 0.78, 0.42];
    if (!playing || reduceMotion.current) {
      waveBars.forEach((bar, idx) => {
        bar.stopAnimation();
        bar.setValue(resting[idx]);
      });
      return;
    }
    const targets = [
      [0.35, 0.92],
      [0.52, 1],
      [0.42, 0.88],
      [0.28, 0.76],
    ];
    const loops = waveBars.map((bar, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, {
            toValue: targets[idx][1],
            duration: 280 + idx * 55,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(bar, {
            toValue: targets[idx][0],
            duration: 260 + idx * 45,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach(loop => loop.start());
    return () => {
      loops.forEach(loop => loop.stop());
      waveBars.forEach((bar, idx) => bar.setValue(resting[idx]));
    };
  }, [playing, waveBars]);

  useEffect(() => {
    const channel = attrib.channel || (attrib.inviteCode ? 'referral' : 'direct');
    const lang = attrib.language || 'ja-JP';
    const template = attrib.hero || 'kr_college';
    const events: { name: string; props: Record<string, string | boolean> }[] = [
      {
        name: 'landing_viewed',
        props: { lang, template, channel, hasInvite: Boolean(attrib.inviteCode) },
      },
    ];
    if (attrib.inviteCode) {
      events.push({
        name: 'invite_link_landed',
        props: { channel, lang, template },
      });
    }
    landing.current = trackPublic(anonymousId, events);
  }, []);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => () => stopVoice.current(), []);

  async function waitForLanding() {
    // A stalled telemetry request must not block sign-in.
    await Promise.race([landing.current, new Promise(resolve => setTimeout(resolve, 1000))]);
  }

  function authMeta() {
    return {
      anonymousId: anonymousId,
      channel: attrib.channel,
      utmCampaign: attrib.utmCampaign,
    };
  }

  function currentChannel() {
    return attrib.channel || (attrib.inviteCode ? 'referral' : 'direct');
  }

  function playTeaser() {
    stopVoice.current();
    if (playing) {
      setPlaying(false);
      return;
    }
    const item = teasers[selectedLang];
    setPlaying(true);
    void trackPublic(anonymousId, [
      {
        name: 'voice_teaser_played',
        props: { lang: selectedLang, template: selectedTemplate, channel: currentChannel() },
      },
    ]);
    stopVoice.current = read(item.line, selectedLang, 1, 0.92, ok => {
      setPlaying(false);
      if (!ok) setMessage('当前设备暂不支持语音试听，仍可直接体验。');
    }, () => {});
  }

  async function enterAsGuest() {
    if (busy) return;
    stopVoice.current();
    setPlaying(false);
    setBusy(true);
    setMessage('');
    try {
      await waitForLanding();
      signIn(await guestLogin({
        quickStart: true,
        avatarCode: selectedTemplate,
        language: selectedLang,
        inviteCode,
        ...authMeta(),
      }));
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function submit(send: boolean) {
    if (busy) return;
    if (!/^\d{11}$/.test(phone)) return setMessage('请输入 11 位测试号码');
    if (!send && !/^\d{6}$/.test(code)) return setMessage('请输入 6 位验证码');
    if (!send && !consent) return setMessage('请先勾选下方演示说明');
    setBusy(true);
    setMessage('');
    try {
      if (send) {
        const result = await sendCode(phone);
        setWait(result.retryAfterSec);
        setMessage('请在后端终端查看验证码，5 分钟内有效');
      } else {
        await waitForLanding();
        signIn(await login(phone, code, consent, inviteCode, authMeta()));
      }
    } catch (error) {
      if (error instanceof ApiError && error.retryAfter) setWait(error.retryAfter);
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const currentHero = showcase.find(h => h.key === selectedTemplate) || showcase[0];
  const currentTeaser = teasers[selectedLang];

  return (
    <View style={s.root}>
      <LinearGradient
        colors={[colors.heroWashTop, colors.bg]}
        locations={[0, 0.55]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.form}>
          <View style={s.headerBlock}>
            <View style={s.brandRow}>
              <Text style={s.brand}>Nexis</Text>
              <Text style={s.badge}>EN · JA · KO</Text>
            </View>
            <Text style={s.tagline}>轻盈的三语日常陪伴</Text>
          </View>

          {!!attrib.inviteCode && (
            <View style={s.attribBanner}>
              <Text style={s.attribText}>
                已自动填入邀请码 {attrib.inviteCode} · 体验或注册即领 +150 心意
              </Text>
            </View>
          )}

          <Animated.View style={[s.showcaseCard, { opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
            <View style={s.art}>
              <Character profile={{ ...defaultProfile, template: selectedTemplate, language: selectedLang }} />
            </View>
            <View style={s.heroInfo}>
              <Text style={s.heroTag}>{currentHero.tag}</Text>
              <Text style={s.heroName}>{currentHero.label}</Text>
              <Text style={s.quoteLine}>{currentTeaser.line}</Text>
              <Text style={s.quoteZh}>{currentTeaser.zh}</Text>
              <View style={s.voiceRow}>
                <AppleButton
                  title={playing ? '停止试听' : '试听开场语音'}
                  variant="tinted"
                  size="sm"
                  onPress={playTeaser}
                />
                {playing && (
                  <View style={s.voiceWave} accessible={false}>
                    {waveBars.map((bar, idx) => (
                      <Animated.View
                        key={idx}
                        style={[s.voiceWaveBar, { transform: [{ scaleY: bar }] }]}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </Animated.View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.pillScroll}>
            {showcase.map(h => (
              <Pressable
                key={h.key}
                onPress={() => {
                  stopVoice.current();
                  setPlaying(false);
                  setSelectedTemplate(h.key);
                  void trackPublic(anonymousId, [
                    {
                      name: 'hero_preview_selected',
                      props: { template: h.key, lang: selectedLang, channel: currentChannel() },
                    },
                  ]);
                }}
                style={({ pressed }) => [s.heroPill, selectedTemplate === h.key && s.heroPillActive, pressed && applePress]}
              >
                <Text style={[s.heroPillText, selectedTemplate === h.key && s.heroPillTextActive]}>{h.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <SegmentedControl<LanguageOption>
            value={selectedLang}
            onChange={lang => {
              stopVoice.current();
              setPlaying(false);
              setSelectedLang(lang);
              void trackPublic(anonymousId, [
                {
                  name: 'language_preview_selected',
                  props: { lang, template: selectedTemplate, channel: currentChannel() },
                },
              ]);
            }}
            options={(['en-US', 'ja-JP', 'ko-KR'] as LanguageOption[]).map(lang => ({
              value: lang,
              label: `${teasers[lang].label}模式`,
            }))}
          />

          <GradientButton
            title={busy ? '请稍候…' : `开始体验 · ${currentHero.label}（${currentTeaser.label}）`}
            onPress={enterAsGuest}
            disabled={busy}
          />
          <Text style={s.guestHint}>无需验证直接体验 · 初始 100 心动值 · 签到第 3 天赠保护卡</Text>

          <View style={s.utilityRow}>
            <Pressable onPress={() => setShowInvite(v => !v)} hitSlop={6}
              style={({ pressed }) => pressed && plainPress}>
              <Text style={s.utilityLink}>{showInvite ? '收起邀请码' : '填写邀请码'}</Text>
            </Pressable>
            <Text style={s.utilityDot}>·</Text>
            <Pressable onPress={() => setShowPhoneLogin(v => !v)} hitSlop={6}
              style={({ pressed }) => pressed && plainPress}>
              <Text style={s.utilityLink}>{showPhoneLogin ? '收起手机号登录' : '手机号登录'}</Text>
            </Pressable>
          </View>

          {showInvite && (
            <TextInput
              editable={!busy}
              value={inviteCode}
              onChangeText={value => setInviteCode(value.toUpperCase())}
              maxLength={12}
              autoCapitalize="characters"
              placeholder="输入好友邀请码（双方各得 150 心动值）"
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
          )}

          {showPhoneLogin && (
            <View style={s.phoneCard}>
              <Text style={s.phoneCardTitle}>手机号登录</Text>
              <TextInput
                editable={!busy}
                value={phone}
                onChangeText={value => { setPhone(value); setWait(0); setCode(''); setMessage(''); }}
                keyboardType="phone-pad"
                maxLength={11}
                placeholder="11 位测试号码"
                placeholderTextColor={colors.inkMuted}
                style={s.input}
              />
              <View style={s.row}>
                <TextInput
                  editable={!busy}
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="6 位验证码"
                  placeholderTextColor={colors.inkMuted}
                  style={[s.input, { flex: 1 }]}
                />
                <AppleButton
                  disabled={busy || wait > 0}
                  onPress={() => submit(true)}
                  variant="tinted"
                  size="md"
                  shape="rounded"
                  title={wait ? `${wait}s 后重试` : '获取验证码'}
                  style={{ minHeight: 46 }}
                />
              </View>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }}
                onPress={() => setConsent(!consent)}
                style={({ pressed }) => [s.checkRow, pressed && pressFeedback]}>
                <View style={[s.checkBox, consent && s.checkBoxActive]}>
                  {consent && <View style={s.checkMark} />}
                </View>
                <Text style={[s.note, { flex: 1 }]}>我同意演示使用协议和隐私说明。仅用虚构号码，聊天、记忆及偏好保存在本机。</Text>
              </Pressable>
              <GradientButton variant="secondary" title={busy ? '请稍候…' : '确认登录'} onPress={() => submit(false)} disabled={busy} />
            </View>
          )}

          {!!message && <Text accessibilityLiveRegion="polite" style={s.accent}>{message}</Text>}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 36 },
  form: { width: '100%', maxWidth: 432, gap: 14 },
  headerBlock: { gap: 4 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { ...typography.brand },
  tagline: { ...typography.bodyMuted, fontSize: 13 },
  badge: { color: colors.inkSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 0.8, backgroundColor: colors.surfaceMuted, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
  attribBanner: { backgroundColor: colors.surfaceAccent, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  attribText: { color: colors.primaryText, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  showcaseCard: { flexDirection: 'row', gap: 16, padding: 16, borderRadius: radius.sheet, backgroundColor: colors.surface, alignItems: 'center', ...shadows.card },
  art: { width: 116, height: 152, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.portraitBg },
  heroInfo: { flex: 1, gap: 6 },
  heroTag: { ...typography.overline },
  heroName: { ...typography.h1 },
  quoteLine: { ...typography.quote, fontSize: 13.5, lineHeight: 20 },
  quoteZh: { ...typography.bodyMuted, fontSize: 12.5, lineHeight: 19 },
  voiceBtn: { alignSelf: 'flex-start', marginTop: 4, backgroundColor: colors.surfaceAccent, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 6 },
  voiceBtnText: { color: colors.primaryText, fontSize: 12, fontWeight: '600' },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  voiceWave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 18 },
  voiceWaveBar: { width: 3, height: 14, borderRadius: 2, backgroundColor: colors.primary },
  pillScroll: { gap: 8, paddingVertical: 2 },
  heroPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  heroPillActive: { backgroundColor: colors.appleDark },
  heroPillText: { color: colors.inkSecondary, fontSize: 12.5, fontWeight: '600', letterSpacing: -0.1 },
  heroPillTextActive: { color: colors.inkInverse, fontWeight: '600' },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { flex: 1, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center' },
  langPillActive: { backgroundColor: colors.primarySoft },
  langPillText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500' },
  langPillTextActive: { color: colors.primaryText, fontWeight: '600' },
  checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingVertical: 2 },
  checkBox: { width: 17, height: 17, borderRadius: 4, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  checkBoxActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkMark: { width: 5, height: 9, borderRightWidth: 1.8, borderBottomWidth: 1.8, borderColor: colors.inkInverse, transform: [{ rotate: '45deg' }, { translateY: -1 }] },
  note: { color: colors.inkSecondary, fontSize: 12, lineHeight: 19 },
  guestHint: { ...typography.caption, textAlign: 'center', marginTop: -4 },
  utilityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 2 },
  utilityLink: { color: colors.primaryText, fontSize: 13, fontWeight: '600' },
  utilityDot: { color: colors.inkMuted, fontSize: 13 },
  phoneCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: 16, gap: 12, ...shadows.soft },
  phoneCardTitle: { fontFamily: fonts.serif, color: colors.ink, fontSize: 16, fontWeight: '600' },
  input: { color: colors.ink, backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, height: 46 },
  row: { flexDirection: 'row', gap: 10 },
  send: { justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.surfaceMuted, borderRadius: radius.md },
  sendText: { color: colors.ink, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  accent: { color: colors.danger, fontSize: 13, lineHeight: 20, textAlign: 'center' },
});
