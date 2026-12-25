import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { read } from '../services/voice';
import { colors, radius, shadows } from '../theme/theme';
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
  const anonIdRef = useRef(getOrCreateAnonymousId());
  const attribRef = useRef(readLandingAttribution());
  const [selectedTemplate, setSelectedTemplate] = useState<AvatarTemplate>(attribRef.current.hero || 'kr_college');
  const [selectedLang, setSelectedLang] = useState<LanguageOption>(attribRef.current.language || 'ja-JP');
  const [playing, setPlaying] = useState(false);
  const stopVoice = useRef<() => void>(() => {});
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [inviteCode, setInviteCode] = useState(attribRef.current.inviteCode || '');
  const [showInvite, setShowInvite] = useState(Boolean(attribRef.current.inviteCode));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState(expired ? '登录已过期，请重新登录' : '');

  useEffect(() => {
    const attrib = attribRef.current;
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
    void trackPublic(anonIdRef.current, events);
  }, []);

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  useEffect(() => () => stopVoice.current(), []);

  function authMeta() {
    return {
      anonymousId: anonIdRef.current,
      channel: attribRef.current.channel,
      utmCampaign: attribRef.current.utmCampaign,
    };
  }

  function currentChannel() {
    return attribRef.current.channel || (attribRef.current.inviteCode ? 'referral' : 'direct');
  }

  function playTeaser() {
    stopVoice.current();
    if (playing) {
      setPlaying(false);
      return;
    }
    const item = teasers[selectedLang];
    setPlaying(true);
    void trackPublic(anonIdRef.current, [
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
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.form}>
          <View style={s.brandRow}>
            <Text style={s.brand}>Nexis</Text>
            <Text style={s.badge}>EN · JA · KO</Text>
          </View>

          {!!attribRef.current.inviteCode && (
            <View style={s.attribBanner}>
              <Text style={s.attribText}>
                已自动填入邀请码 {attribRef.current.inviteCode} · 注册或体验即领 150 心动值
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
                <Text style={s.voiceBtnText}>{playing ? '停止试听' : '试听开场语音'}</Text>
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
                  void trackPublic(anonIdRef.current, [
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
                  void trackPublic(anonIdRef.current, [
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
            title={busy ? '请稍候…' : `开始体验 · ${currentHero.label}（${currentTeaser.label}）`}
            onPress={enterAsGuest}
            disabled={busy}
          />
          <Text style={s.guestHint}>无需验证直接体验 · 初始 100 心动值 · 签到第 3 天赠保护卡</Text>

          <Pressable onPress={() => setShowInvite(v => !v)}>
            <Text style={s.inviteToggle}>
              {showInvite ? '收起邀请码' : '填写好友邀请码（双方各得 150 心动值）'}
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
              placeholderTextColor={colors.inkMuted}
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
            <Pressable disabled={busy || wait > 0} onPress={() => submit(true)} style={s.send}>
              <Text style={s.sendText}>{wait ? `${wait}s 后重试` : '获取验证码'}</Text>
            </Pressable>
          </View>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} onPress={() => setConsent(!consent)}>
            <Text style={s.note}>{consent ? '已勾选  ' : '未勾选  '}我同意演示使用协议和隐私说明。仅用虚构号码，聊天、记忆及偏好保存在本机。</Text>
          </Pressable>
          {!!message && <Text accessibilityLiveRegion="polite" style={s.accent}>{message}</Text>}
          <GradientButton variant="secondary" title={busy ? '请稍候…' : '手机号登录'} onPress={() => submit(false)} disabled={busy} />
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 32 },
  form: { width: '100%', maxWidth: 440, gap: 12 },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: colors.ink, fontWeight: '700', fontSize: 24, letterSpacing: 0.6 },
  badge: { color: colors.inkSecondary, fontSize: 11, fontWeight: '600', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  attribBanner: { backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 9 },
  attribText: { color: colors.primaryText, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  showcaseCard: { flexDirection: 'row', gap: 14, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', ...shadows.soft },
  art: { width: 108, height: 140, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.portraitBg },
  heroInfo: { flex: 1, gap: 5 },
  heroTag: { color: colors.accentText, fontSize: 11, fontWeight: '600' },
  heroName: { color: colors.ink, fontSize: 17, fontWeight: '700' },
  quoteLine: { color: colors.ink, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
  quoteZh: { color: colors.inkSecondary, fontSize: 12, lineHeight: 18 },
  voiceBtn: { alignSelf: 'flex-start', marginTop: 4, backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  voiceBtnText: { color: colors.primaryText, fontSize: 12, fontWeight: '600' },
  pillScroll: { gap: 8, paddingVertical: 2 },
  heroPill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  heroPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  heroPillText: { color: colors.inkSecondary, fontSize: 12, fontWeight: '500' },
  heroPillTextActive: { color: colors.inkInverse, fontWeight: '600' },
  langRow: { flexDirection: 'row', gap: 8 },
  langPill: { flex: 1, paddingVertical: 9, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', borderWidth: 1, borderColor: colors.border },
  langPillActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  langPillText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500' },
  langPillTextActive: { color: colors.primaryText, fontWeight: '600' },
  note: { color: colors.inkSecondary, fontSize: 12, lineHeight: 19 },
  guestHint: { color: colors.inkMuted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  inviteToggle: { color: colors.primaryText, fontSize: 13, fontWeight: '600', textAlign: 'center', paddingVertical: 2 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { color: colors.inkMuted, fontSize: 12 },
  input: { color: colors.ink, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, height: 46 },
  row: { flexDirection: 'row', gap: 10 },
  send: { justifyContent: 'center', paddingHorizontal: 14, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md },
  sendText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  accent: { color: colors.danger, fontSize: 13, lineHeight: 20 },
});
