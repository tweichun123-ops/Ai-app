import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { read } from '../services/voice';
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
    line: "I saved two seats for us. Ready to practice a little today?",
    zh: '我留好了两个位置。今天一起轻松练一句吧？',
  },
  'ja-JP': {
    label: '日语',
    line: 'ねえ、今日は鎌倉の海を見に行かない？',
    zh: '呐，今天要不要一起去镰仓看海？',
  },
  'ko-KR': {
    label: '韩语',
    line: '오늘 한강에서 라면 먹을래? 내가 기다릴게.',
    zh: '今天去汉江边吃拉面吗？我等你呀。',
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
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [inviteCode, setInviteCode] = useState(attrib.inviteCode || '');
  const [showInvite, setShowInvite] = useState(Boolean(attrib.inviteCode));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState(expired ? '登录已过期，请重新登录' : '');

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
      if (!ok) setMessage('当前设备暂不支持语音试听，仍可直接试聊。');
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
    <LinearGradient colors={['#38233d', '#171425', '#100f1b']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.form}>
          <View style={s.brandRow}>
            <Text style={s.brand}>Nexis   ✦</Text>
            <Text style={s.badge}>EN · JA · KO</Text>
          </View>

          {!!attrib.inviteCode && (
            <View style={s.attribBanner}>
              <Text style={s.attribText}>
                已自动填入邀请码 {attrib.inviteCode} · 注册/试聊即领 +150 ♥
              </Text>
            </View>
          )}

          <View style={s.showcaseCard}>
            <View style={s.art}>
              <Character profile={{ ...defaultProfile, template: selectedTemplate, language: selectedLang }} />
            </View>
            <View style={s.heroInfo}>
              <Text style={s.heroTag}>{currentHero.tag}</Text>
              <Text style={s.heroName}>{currentHero.label}</Text>
              <Text style={s.quoteLine}>{currentTeaser.line}</Text>
              <Text style={s.quoteZh}>{currentTeaser.zh}</Text>
              <Pressable onPress={playTeaser} style={s.voiceBtn}>
                <Text style={s.voiceBtnText}>{playing ? '⏹ 停止试听' : '♪ 试听他的开场白'}</Text>
              </Pressable>
            </View>
          </View>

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
                style={[s.heroPill, selectedTemplate === h.key && s.heroPillActive]}
              >
                <Text style={[s.heroPillText, selectedTemplate === h.key && s.heroPillTextActive]}>{h.label}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={s.langRow}>
            {(['en-US', 'ja-JP', 'ko-KR'] as LanguageOption[]).map(lang => (
              <Pressable
                key={lang}
                onPress={() => {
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
                style={[s.langPill, selectedLang === lang && s.langPillActive]}
              >
                <Text style={[s.langPillText, selectedLang === lang && s.langPillTextActive]}>
                  {teasers[lang].label}模式
                </Text>
              </Pressable>
            ))}
          </View>

          <GradientButton
            title={busy ? '请稍候…' : `和「${currentHero.label}」1 秒试聊（${currentTeaser.label}）`}
            onPress={enterAsGuest}
            disabled={busy}
          />
          <Text style={s.guestHint}>免验证码直进聊天 · 送 100 心动值 + 七日签到第 3 天送连胜冻结卡</Text>

          <Pressable onPress={() => setShowInvite(v => !v)}>
            <Text style={s.inviteToggle}>
              {showInvite ? '▾ 收起邀请码' : '▸ 填写好友邀请码（双方各得 150 心动值）'}
            </Text>
          </Pressable>
          {showInvite && (
            <TextInput
              editable={!busy}
              value={inviteCode}
              onChangeText={value => setInviteCode(value.toUpperCase())}
              maxLength={12}
              autoCapitalize="characters"
              placeholder="例如：NX1A2B3C"
              placeholderTextColor="#b7adc3"
              style={s.input}
            />
          )}

          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>或使用手机号登录</Text>
            <View style={s.dividerLine} />
          </View>

          <TextInput
            editable={!busy}
            value={phone}
            onChangeText={value => { setPhone(value); setWait(0); setCode(''); setMessage(''); }}
            keyboardType="phone-pad"
            maxLength={11}
            placeholder="11 位测试号码"
            placeholderTextColor="#b7adc3"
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
              placeholderTextColor="#b7adc3"
              style={[s.input, { flex: 1 }]}
            />
            <Pressable disabled={busy || wait > 0} onPress={() => submit(true)} style={s.send}>
              <Text style={s.accent}>{wait ? `${wait}s 后重试` : '获取验证码'}</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent(!consent)}>
            <Text style={s.note}>{consent ? '☑' : '☐'}  我同意演示使用协议和隐私说明。仅用虚构号码，聊天、记忆及偏好保存在本机。</Text>
          </Pressable>
          {!!message && <Text accessibilityLiveRegion="polite" style={s.accent}>{message}</Text>}
          <GradientButton variant="secondary" title={busy ? '请稍候…' : '手机号登录  →'} onPress={() => submit(false)} disabled={busy} />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const s = StyleSheet.create({
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  form: { width: '100%', maxWidth: 440, gap: 12 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: '#ffb6ad', fontWeight: '800', fontSize: 23, letterSpacing: 1 },
  badge: { color: '#a6e7cd', fontSize: 11, fontWeight: '800', backgroundColor: '#ffffff14', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 10 },
  attribBanner: { backgroundColor: '#1f3a34', borderWidth: 1, borderColor: '#95e1cf66', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  attribText: { color: '#a6e7cd', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  showcaseCard: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 20, backgroundColor: '#251c35cc', borderWidth: 1, borderColor: '#ff9baf44', alignItems: 'center' },
  art: { width: 108, height: 140, borderRadius: 16, overflow: 'hidden' },
  heroInfo: { flex: 1, gap: 5 },
  heroTag: { color: '#ffc3b5', fontSize: 11, fontWeight: '700' },
  heroName: { color: '#fff3eb', fontSize: 17, fontWeight: '800' },
  quoteLine: { color: '#fff8f2', fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  quoteZh: { color: '#d5c8dd', fontSize: 12, lineHeight: 17 },
  voiceBtn: { alignSelf: 'flex-start', marginTop: 2, backgroundColor: '#52304c', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  voiceBtnText: { color: '#ffd9dc', fontSize: 12, fontWeight: '700' },
  pillScroll: { gap: 8, paddingVertical: 2 },
  heroPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 14, backgroundColor: '#2b243c', borderWidth: 1, borderColor: '#ffffff1f' },
  heroPillActive: { backgroundColor: '#69344f', borderColor: '#ff9baf' },
  heroPillText: { color: '#d7cae3', fontSize: 12, fontWeight: '600' },
  heroPillTextActive: { color: '#fff5ee', fontWeight: '700' },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { flex: 1, paddingVertical: 8, borderRadius: 14, backgroundColor: '#252038', alignItems: 'center', borderWidth: 1, borderColor: '#ffffff1a' },
  langPillActive: { backgroundColor: '#95e1cf', borderColor: '#95e1cf' },
  langPillText: { color: '#d8c8ff', fontSize: 12, fontWeight: '700' },
  langPillTextActive: { color: '#14332a' },
  note: { color: '#d5c8dd', fontSize: 12, lineHeight: 19 },
  guestHint: { color: '#a8d9cd', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  inviteToggle: { color: '#ffc3b5', fontSize: 13, fontWeight: '600', textAlign: 'center', paddingVertical: 2 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#ffffff24' },
  dividerText: { color: '#a89cb8', fontSize: 12 },
  input: { color: 'white', backgroundColor: '#312b41', borderRadius: 14, paddingHorizontal: 16, height: 48 },
  row: { flexDirection: 'row', gap: 10 },
  send: { justifyContent: 'center', paddingHorizontal: 14, backgroundColor: '#492d46', borderRadius: 14 },
  accent: { color: '#ffb8bb', lineHeight: 20 },
});
