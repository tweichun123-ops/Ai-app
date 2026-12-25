import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Card } from '../components/Card';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { Portrait } from '../components/Portrait';
import { useAccount } from '../services/session';
import { errorText } from '../services/api';
import { colors } from '../theme/theme';
import { RootStackParamList } from '../types/navigation';
import { AvatarTemplate, CustomizationProfile, defaultProfile, LanguageOption, VoiceType } from '../types/customization';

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

const stepTitles = ['语言选择', '形象匹配', '性格设置', '声线与称呼', '确认搭档'];

export function CustomizationWizardScreen({ navigation }: Props) {
  const { api, profile: saved, experiments, saveProfile, signOut } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState(0);
  const [profile, setProfile] = useState<CustomizationProfile>(saved || defaultProfile);

  const selectedTemplate = useMemo(() => templates.find((t) => t.key === profile.template) ?? templates[0], [profile.template]);
  const quickHighlight = experiments.quick_onboarding === 'treatment';

  useEffect(() => {
    void api.track('onboarding_step_viewed', { step, editing: Boolean(saved) });
  }, [api, step, saved]);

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

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.headerRow}>
        <Pressable disabled={busy} onPress={onBack}><Text style={styles.back}>{step || saved ? '← 返回' : '退出登录'}</Text></Pressable>
        <Text style={styles.header}>定制搭档</Text>
        <Text style={styles.progress}>{step + 1}/5</Text>
      </View>

      {!saved && (
        <View style={[styles.quickBar, quickHighlight && styles.quickBarHighlight]}>
          <Text style={styles.quickText}>想先体验对话？可先跳过精细设置，随时回来调整。</Text>
          <Pressable disabled={busy} onPress={skipAndStart} style={styles.quickBtn}>
            <Text style={styles.quickBtnText}>跳过定制 · 默认开聊</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.split}>
        <ScrollView key={step} keyboardShouldPersistTaps="handled" style={styles.left} contentContainerStyle={{ gap: 12, paddingBottom: 24 }}>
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
                <Text style={styles.hint}>发色仅用于下方简笔示意，精绘立绘保持角色原画发色。</Text>
                <View style={styles.rowWrap}>
                  {(['black', 'brown', 'gold'] as const).map((c) => (
                    <ChoicePill key={c} active={profile.hairColor === c} label={{ black: '黑色', brown: '棕色', gold: '金色' }[c]} onPress={() => setProfile((p) => ({ ...p, hairColor: c }))} />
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
              <MetricRow label="温柔度" value={profile.warmth} onMinus={() => setProfile((p) => ({ ...p, warmth: Math.max(0, p.warmth - 5) }))} onPlus={() => setProfile((p) => ({ ...p, warmth: Math.min(100, p.warmth + 5) }))} />
              <MetricRow label="主动度" value={profile.initiative} onMinus={() => setProfile((p) => ({ ...p, initiative: Math.max(0, p.initiative - 5) }))} onPlus={() => setProfile((p) => ({ ...p, initiative: Math.min(100, p.initiative + 5) }))} />
              <MetricRow label="幽默感" value={profile.humor} onMinus={() => setProfile((p) => ({ ...p, humor: Math.max(0, p.humor - 5) }))} onPlus={() => setProfile((p) => ({ ...p, humor: Math.min(100, p.humor + 5) }))} />
              <MetricRow label="陪伴黏度" value={profile.possessiveness} onMinus={() => setProfile((p) => ({ ...p, possessiveness: Math.max(0, p.possessiveness - 5) }))} onPlus={() => setProfile((p) => ({ ...p, possessiveness: Math.min(100, p.possessiveness + 5) }))} />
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
                <TextInput maxLength={24} value={profile.nickname} onChangeText={(text) => setProfile((p) => ({ ...p, nickname: text }))} style={styles.input} placeholder="例如：小仙女" placeholderTextColor="#b8a9d8" />
              </Card>
            </>
          )}

          {step === 4 && (
            <Card glow>
              <Text style={styles.label}>准备好见面了吗？</Text>
              <Text style={styles.desc}>搭档已准备就绪，保存后立即进入聊天，随时可在衣橱与设置中调整。</Text>
            </Card>
          )}

          {!!error && <Text style={{ color: '#ffadb9' }}>{error}</Text>}
          <GradientButton disabled={busy} title={busy ? '请稍候…' : step < 4 ? '下一步 →' : saved ? '保存调整' : '保存并开始聊天'} onPress={onNext} />
        </ScrollView>

        <ScrollView style={styles.right}>
          <Card glow style={{ flex: 1 }}>
            <Text style={styles.previewTitle}>形象预览</Text>
            <View style={styles.previewImage}><Character profile={profile} /></View>
            {step === 1 && <>
              <Text style={styles.previewMeta}>发色与体型示意</Text>
              <View style={styles.previewImage}><Portrait profile={profile} /></View>
            </>}
            <Text style={styles.previewName}>{selectedTemplate.label}</Text>
            <Text style={styles.previewMeta}>{languageOptions.find(o => o.key === profile.language)?.label} · {voices.find(o => o.key === profile.voice)?.label}</Text>
            <Text style={styles.previewMeta}>温柔 {profile.warmth} · 主动 {profile.initiative}</Text>
            <Text style={styles.previewMeta}>幽默 {profile.humor} · 黏度 {profile.possessiveness}</Text>
            <Text style={styles.previewMeta}>称呼：{profile.nickname}</Text>
          </Card>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function ChoicePill({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, active && styles.pillActive]}>
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </Pressable>
  );
}

function MetricRow({ label, value, onMinus, onPlus }: { label: string; value: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={styles.metricRow}>
      <Text style={styles.metricLabel}>{label}</Text>
      <View style={styles.metricControls}>
        <Pressable onPress={onMinus} style={styles.metricBtn}><Text style={styles.metricBtnText}>-</Text></Pressable>
        <Text style={styles.metricValue}>{value}</Text>
        <Pressable onPress={onPlus} style={styles.metricBtn}><Text style={styles.metricBtnText}>+</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#121126', paddingTop: 32, width: '100%', maxWidth: 840, alignSelf: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  back: { color: '#d8c8ff', fontSize: 14 },
  header: { color: '#fff', fontSize: 20, fontWeight: '700' },
  progress: { color: '#ffd7ea', fontSize: 13 },
  quickBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#241e38',
    flexWrap: 'wrap',
  },
  quickBarHighlight: {
    borderWidth: 1,
    borderColor: '#ff9baf',
    backgroundColor: '#3a223a',
  },
  quickText: { color: '#d8c8ff', fontSize: 12, flex: 1, minWidth: 160 },
  quickBtn: { backgroundColor: '#ffb2b7', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  quickBtnText: { color: '#35142b', fontWeight: '700', fontSize: 12 },
  split: { flex: 1, flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingBottom: 12 },
  left: { flex: 1 },
  right: { flex: 1 },
  stepTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginBottom: 2 },
  label: { color: '#fff', fontSize: 15, fontWeight: '600', marginBottom: 8 },
  subLabel: { color: '#d5c5ff', marginTop: 6, marginBottom: 2 },
  hint: { color: '#afa1cc', fontSize: 11, lineHeight: 16, marginBottom: 6 },
  desc: { color: '#d0c0ff', lineHeight: 20, marginBottom: 10 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 9, paddingVertical: 8 },
  pillActive: { borderColor: '#FF5E8A', backgroundColor: 'rgba(255,94,138,0.2)' },
  pillText: { color: '#ddd', fontSize: 12 },
  pillTextActive: { color: '#fff' },
  input: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', color: '#fff', paddingHorizontal: 10 },
  metricRow: { flexWrap: 'wrap', gap: 6, paddingVertical: 6 },
  metricLabel: { color: '#fff' },
  metricControls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  metricBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.14)' },
  metricBtnText: { color: '#fff', fontWeight: '700' },
  metricValue: { color: '#ffd7ea', minWidth: 30, textAlign: 'center' },
  previewTitle: { color: colors.textPrimary, fontWeight: '700', marginBottom: 8 },
  previewImage: { width: '100%', aspectRatio: 240 / 312, overflow: 'hidden', borderRadius: 12, marginBottom: 10 },
  previewName: { color: '#fff', fontSize: 14, fontWeight: '600', marginBottom: 6 },
  previewMeta: { color: '#d0c0ff', fontSize: 12, marginBottom: 4 },
});
