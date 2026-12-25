import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GradientButton } from '../components/GradientButton';
import { Character } from '../components/Character';
import { defaultProfile } from '../types/customization';
import { ApiError, errorText, guestLogin, login, sendCode } from '../services/api';
import { useSession } from '../services/session';

export function LoginScreen() {
  const { signIn, expired } = useSession();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState(expired ? '登录已过期，请重新登录' : '');

  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function enterAsGuest() {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      signIn(await guestLogin({ quickStart: true, inviteCode }));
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
        signIn(await login(phone, code, consent, inviteCode));
      }
    } catch (error) {
      if (error instanceof ApiError && error.retryAfter) setWait(error.retryAfter);
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <LinearGradient colors={['#38233d', '#171425', '#100f1b']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
        <View style={s.form}>
          <Text style={s.brand}>Nexis   ✦</Text>
          <View style={s.art}><Character profile={defaultProfile} /></View>
          <Text style={s.title}>从一句 Hello 开始</Text>
          <Text style={s.note}>选一位合拍的搭档，聊日常，也练口语。新账号即送 100 心动值。</Text>

          <GradientButton
            title={busy ? '请稍候…' : '1 秒游客试聊（免验证码）'}
            onPress={enterAsGuest}
            disabled={busy}
          />
          <Text style={s.guestHint}>可随时在聊天页绑定手机号，永久保留记忆、穿搭与心动值。</Text>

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
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 42 },
  form: { width: '100%', maxWidth: 400, gap: 13 },
  brand: { color: '#ffb6ad', fontWeight: '800', fontSize: 24, letterSpacing: 1 },
  art: { width: 126, height: 158, borderRadius: 64, overflow: 'hidden', alignSelf: 'center' },
  title: { color: '#fff3eb', fontWeight: '700', fontSize: 27, textAlign: 'center' },
  note: { color: '#d5c8dd', fontSize: 13, lineHeight: 20, textAlign: 'left' },
  guestHint: { color: '#a8d9cd', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  inviteToggle: { color: '#ffc3b5', fontSize: 13, fontWeight: '600', textAlign: 'center', paddingVertical: 2 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#ffffff24' },
  dividerText: { color: '#a89cb8', fontSize: 12 },
  input: { color: 'white', backgroundColor: '#312b41', borderRadius: 14, paddingHorizontal: 16, height: 50 },
  row: { flexDirection: 'row', gap: 10 },
  send: { justifyContent: 'center', paddingHorizontal: 14, backgroundColor: '#492d46', borderRadius: 14 },
  accent: { color: '#ffb8bb', lineHeight: 20 },
});
