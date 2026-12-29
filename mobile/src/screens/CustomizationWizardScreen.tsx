import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Card } from '../components/Card';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { MetricStrip } from '../components/MetricStrip';
import { useAccount } from '../services/session';
import { errorText } from '../services/api';
import { applePress, colors, fonts, plainPress, pressFeedback, radius, shadows, typography } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';
import { AvatarTemplate, CustomizationProfile, defaultProfile, LanguageOption, VoiceType } from '../types/customization';

const hairSwatches = { black: '#262321', brown: '#6B4E3D', gold: '#C4A476' } as const;

type Props = NativeStackScreenProps<RootStackParamList, 'CustomizationWizard' | 'EditCompanion'>;

const languageOptions: { key: LanguageOption; label: string }[] = [
  { key: 'en-US', label: '英语' },
  { key: 'ja-JP', label: '日语' },
  { key: 'ko-KR', label: '韩语' },
];

const templates: { key: AvatarTemplate; label: string }[] = [
  { key: 'kr_college', label: '韩系大学生' },
  { key: 'jp_senior', label: '日系温柔学长' },
  { key: 'us_executive', label: '欧美商务精英' },
  { key: 'sunny_athlete', label: '阳光运动型' },
  { key: 'artistic_musician', label: '艺术系音乐人' },
  { key: 'gentle_researcher', label: '理工温柔研究员' },
];

const voices: { key: VoiceType; label: string }[] = [
  { key: 'kr_soft', label: '轻柔舒缓' },
  { key: 'jp_cool', label: '自然清晰' },
  { key: 'en_deep', label: '低沉平稳' },
];

const stepTitles = ['语言选择', '形象匹配', '性格设置', '声线与称呼', '确认搭档设置'];

export function CustomizationWizardScreen({ navigation }: Props) {
  const { api, profile: saved, experiments, saveProfile, signOut } = useAccount();
  const { width } = useWindowDimensions();
  const wide = width >= 680;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<CustomizationProfile>(saved || defaultProfile);
  const reduceMotion = useRef(false);
  const stepOpacity = useRef(new Animated.Value(1)).current;
  const stepLift = useRef(new Animated.Value(0)).current;

  const selectedTemplate = useMemo(() => templates.find((t) => t.key === profile.template) ?? templates[0], [profile.template]);
  const quickHighlight = experiments.quick_onboarding === 'treatment';

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((val) => {
      if (active) reduceMotion.current = Boolean(val);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (val) => {
      reduceMotion.current = Boolean(val);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    void api.track('onboarding_step_viewed', { step, editing: Boolean(saved) });
  }, [api, step, saved]);

  useEffect(() => {
    if (reduceMotion.current) {
      stepOpacity.setValue(1);
      stepLift.setValue(0);
      return;
    }
    stepOpacity.setValue(0.55);
    stepLift.setValue(8);
    Animated.parallel([
      Animated.timing(stepOpacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(stepLift, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [step, stepOpacity, stepLift]);

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  function skipAndStart() {
    run(async () => {
      await api.track('onboarding_quick_start', { source: 'wizard_skip', step });
      await saveProfile({ ...defaultProfile, nickname: defaultProfile.nickname });
    });
  }

  function onNext() {
    if (step === 3 && !profile.nickname.trim()) return setError('请输入称呼');
    setError('');
    if (step < 4) return setStep(step + 1);
    run(async () => {
      await saveProfile({ ...profile, nickname: profile.nickname.trim() });
      if (saved) navigation.goBack();
    });
  }

  function onBack() {
    setError('');
    if (step > 0) return setStep(step - 1);
    if (saved) navigation.goBack();
    else run(signOut);
  }

  const showBackCircle = step > 0 || Boolean(saved);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          {showBackCircle ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="返回"
              disabled={busy}
              hitSlop={8}
              style={({ pressed }) => [styles.backCircle, pressed && !busy && applePress]}
              onPress={onBack}
            >
              <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
          ) : (
            <Pressable disabled={busy} hitSlop={6} style={({ pressed }) => pressed && !busy && plainPress} onPress={onBack}>
              <Text style={styles.back}>退出登录</Text>
            </Pressable>
          )}
          <Text style={styles.header}>定制搭档</Text>
          <Text style={styles.progress}>{step + 1} / 5</Text>
        </View>

        <View style={styles.progressTrack}>
          {stepTitles.map((title, idx) => (
            <View key={title} style={[styles.progressSeg, idx <= step && styles.progressSegActive]} />
          ))}
        </View>

        {!saved && (
          <View style={[styles.quickBar, quickHighlight && styles.quickBarHighlight]}>
            <Text style={styles.quickText}>想先直接开始？可跳过设置，之后随时调整。</Text>
            <Pressable disabled={busy} onPress={skipAndStart}
              style={({ pressed }) => [styles.quickBtn, pressed && !busy && applePress]}>
              <Text style={styles.quickBtnText}>跳过定制 · 直接开始</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.split, !wide && styles.stacked]}>
          <ScrollView key={step} keyboardShouldPersistTaps="handled" style={wide ? styles.left : undefined} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
            <Animated.View style={{ gap: 12, opacity: stepOpacity, transform: [{ translateY: stepLift }] }}>
              <Text style={styles.stepTitle}>{stepTitles[step]}</Text>
              {step === 0 && (
                <Card>
                  <Text style={styles.label}>选择主要交流语言</Text>
                  <View style={styles.rowWrap}>
                    {languageOptions.map((opt) => (
                      <ChoicePill
                        key={opt.key}
                        active={profile.language === opt.key}
                        label={opt.label}
                        onPress={() => setProfile((p) => ({ ...p, language: opt.key }))}
                      />
                    ))}
                  </View>
                </Card>
              )}

              {step === 1 && (
                <>
                  <Card>
                    <Text style={styles.label}>主模板选择</Text>
                    <View style={styles.rowWrap}>
                      {templates.map((tpl) => (
                        <ChoicePill
                          key={tpl.key}
                          active={profile.template === tpl.key}
                          label={tpl.label}
                          onPress={() => setProfile((p) => ({ ...p, template: tpl.key }))}
                        />
                      ))}
                    </View>
                  </Card>
                  <Card>
                    <Text style={styles.label}>轻度外观自定义</Text>
                    <Text style={styles.subLabel}>发色</Text>
                    <Text style={styles.hint}>发色与体型偏好将保存在搭档资料中，穿搭版型会随体型微调。</Text>
                    <View style={styles.rowWrap}>
                      {(['black', 'brown', 'gold'] as const).map((c) => (
                        <ChoicePill key={c} active={profile.hairColor === c} swatch={hairSwatches[c]} label={{ black: '黑色', brown: '棕色', gold: '金色' }[c]} onPress={() => setProfile((p) => ({ ...p, hairColor: c }))} />
                      ))}
                    </View>
                    <Text style={styles.subLabel}>体型</Text>
                    <View style={styles.rowWrap}>
                      {(['slim', 'fit', 'broad'] as const).map((b) => (
                        <ChoicePill key={b} active={profile.bodyType === b} label={{ slim: '纤细', fit: '匀称', broad: '宽肩' }[b]} onPress={() => setProfile((p) => ({ ...p, bodyType: b }))} />
                      ))}
                    </View>
                  </Card>
                </>
              )}

              {step === 2 && (
                <Card>
                  <Text style={styles.label}>性格偏好</Text>
                  <MetricRow label="温和度" value={profile.warmth} onMinus={() => setProfile((p) => ({ ...p, warmth: Math.max(0, p.warmth - 5) }))} onPlus={() => setProfile((p) => ({ ...p, warmth: Math.min(100, p.warmth + 5) }))} />
                  <MetricRow label="主动度" value={profile.initiative} onMinus={() => setProfile((p) => ({ ...p, initiative: Math.max(0, p.initiative - 5) }))} onPlus={() => setProfile((p) => ({ ...p, initiative: Math.min(100, p.initiative + 5) }))} />
                  <MetricRow label="幽默感" value={profile.humor} onMinus={() => setProfile((p) => ({ ...p, humor: Math.max(0, p.humor - 5) }))} onPlus={() => setProfile((p) => ({ ...p, humor: Math.min(100, p.humor + 5) }))} />
                  <MetricRow label="互动频率" value={profile.possessiveness} onMinus={() => setProfile((p) => ({ ...p, possessiveness: Math.max(0, p.possessiveness - 5) }))} onPlus={() => setProfile((p) => ({ ...p, possessiveness: Math.min(100, p.possessiveness + 5) }))} />
                </Card>
              )}

              {step === 3 && (
                <>
                  <Card>
                    <Text style={styles.label}>朗读风格（系统音色）</Text>
                    <View style={styles.rowWrap}>
                      {voices.map((v) => (
                        <ChoicePill
                          key={v.key}
                          active={profile.voice === v.key}
                          label={v.label}
                          onPress={() => setProfile((p) => ({ ...p, voice: v.key }))}
                        />
                      ))}
                    </View>
                  </Card>
                  <Card>
                    <Text style={styles.label}>专属称呼</Text>
                    <TextInput maxLength={24} value={profile.nickname} onChangeText={(text) => setProfile((p) => ({ ...p, nickname: text }))} style={styles.input} placeholder="例如：你的名字或常用昵称" placeholderTextColor={colors.inkMuted} />
                  </Card>
                </>
              )}

              {step === 4 && (
                <Card tone="accent">
                  <Text style={styles.label}>确认搭档设置</Text>
                  <Text style={styles.desc}>搭档已准备就绪，保存后即可开始对话，随时可在衣橱与设置中调整。</Text>
                </Card>
              )}

              {!!error && <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>}
              <GradientButton disabled={busy} title={busy ? '请稍候…' : step < 4 ? '下一步' : saved ? '保存调整' : '保存并开始聊天'} onPress={onNext} />
            </Animated.View>
          </ScrollView>

          <ScrollView style={wide ? styles.right : undefined} contentContainerStyle={{ paddingBottom: 24 }}>
            <Card>
              <Text style={styles.previewTitle}>形象预览</Text>
              <View style={styles.previewImage}><Character profile={profile} /></View>
              <Text style={styles.previewName}>{selectedTemplate.label}</Text>
              <Text style={styles.previewMeta}>{languageOptions.find(o => o.key === profile.language)?.label} · {voices.find(o => o.key === profile.voice)?.label} · 称呼：{profile.nickname}</Text>
              <View style={{ marginTop: 6 }}>
                <MetricStrip
                  items={[
                    { value: profile.warmth, label: '温和' },
                    { value: profile.initiative, label: '主动' },
                    { value: profile.humor, label: '幽默' },
                    { value: profile.possessiveness, label: '互动' },
                  ]}
                />
              </View>
            </Card>
          </ScrollView>
        </View>
      </View>
    </SafeAreaView>
  );
}

function ChoicePill({ label, active, swatch, onPress }: { label: string; active: boolean; swatch?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.pill, active && styles.pillActive, pressed && applePress]}>
      {!!swatch && <View style={[styles.swatchDot, { backgroundColor: swatch }]} />}
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </Pressable>
  );
}

function MetricRow({ label, value, onMinus, onPlus }: { label: string; value: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.metricRow}>
      <View style={styles.metricInfo}>
        <Text style={styles.metricLabel}>{label}</Text>
        <View style={styles.metricBarTrack}>
          <View style={[styles.metricBarFill, { width: `${Math.max(0, Math.min(100, value))}%` }]} />
        </View>
      </View>
      <View style={styles.metricControls}>
        <Pressable onPress={onMinus} style={({ pressed }) => [styles.metricBtn, pressed && applePress]}>
          <Text style={styles.metricBtnText}>−</Text>
        </Pressable>
        <Text style={styles.metricValue}>{value}</Text>
        <Pressable onPress={onPlus} style={({ pressed }) => [styles.metricBtn, pressed && applePress]}>
          <Text style={styles.metricBtnText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  inner: { flex: 1, paddingTop: 20, width: '100%', maxWidth: 840, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  backCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.soft,
  },
  backGlyph: { fontSize: 22, lineHeight: 24, color: colors.ink, marginTop: -2, fontWeight: '400' },
  back: { color: colors.primaryText, fontSize: 14, fontWeight: '500' },
  header: { fontFamily: fonts.serif, color: colors.ink, fontSize: 19, fontWeight: '600' },
  progress: { color: colors.inkMuted, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  progressTrack: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, marginBottom: 14 },
  progressSeg: { flex: 1, height: 2.5, borderRadius: 2, backgroundColor: colors.border },
  progressSegActive: { backgroundColor: colors.primary },
  quickBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexWrap: 'wrap',
  },
  quickBarHighlight: {
    borderColor: 'transparent',
    backgroundColor: colors.surfaceAccent,
  },
  quickText: { color: colors.inkSecondary, fontSize: 12, flex: 1, minWidth: 160 },
  quickBtn: { backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 },
  quickBtnText: { color: colors.inkInverse, fontWeight: '600', fontSize: 12 },
  split: { flex: 1, flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingBottom: 12 },
  stacked: { flexDirection: 'column' },
  left: { flex: 1 },
  right: { flex: 1 },
  stepTitle: { ...typography.h1, marginBottom: 2 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600', marginBottom: 8 },
  subLabel: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', marginTop: 8, marginBottom: 2 },
  hint: { ...typography.caption, marginBottom: 6 },
  desc: { ...typography.bodyMuted, fontSize: 14, lineHeight: 21 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, paddingHorizontal: 14, paddingVertical: 8 },
  swatchDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: 'rgba(31, 28, 26, 0.14)' },
  pillActive: { backgroundColor: colors.appleDark },
  pillText: { color: colors.inkSecondary, fontSize: 13, fontWeight: '500', letterSpacing: -0.1 },
  pillTextActive: { color: colors.inkInverse, fontWeight: '600' },
  input: { height: 44, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.borderStrong, color: colors.ink, paddingHorizontal: 12 },
  metricRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 14, paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border },
  metricInfo: { flex: 1, gap: 6 },
  metricLabel: { color: colors.ink, fontSize: 14, fontWeight: '500' },
  metricBarTrack: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  metricBarFill: { height: 4, borderRadius: 2, backgroundColor: colors.primary },
  metricControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metricBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillGray },
  metricBtnText: { color: colors.ink, fontSize: 17, fontWeight: '500' },
  metricValue: { color: colors.primaryText, fontWeight: '600', minWidth: 30, textAlign: 'center', fontVariant: ['tabular-nums'] },
  previewTitle: { color: colors.ink, fontWeight: '600', marginBottom: 8 },
  previewImage: { width: '100%', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: radius.md, marginBottom: 10, backgroundColor: colors.portraitBg },
  previewName: { fontFamily: fonts.serif, color: colors.ink, fontSize: 17, fontWeight: '600', marginBottom: 4 },
  previewMeta: { color: colors.inkSecondary, fontSize: 12, marginBottom: 4 },
});
