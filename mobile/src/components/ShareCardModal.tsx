import React, { useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAccount } from '../services/session';
import { ShareCard } from '../types/chat';

export function ShareCardModal({ card, onClose }: { card: ShareCard | null; onClose: () => void }) {
  const { api } = useAccount();
  const [notice, setNotice] = useState('');

  async function doShare() {
    if (!card) return;
    try {
      if (Platform.OS === 'web') {
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        if (nav?.clipboard?.writeText) {
          await nav.clipboard.writeText(card.shareText);
          setNotice('已复制分享文案，可粘贴到微信或小红书。');
        } else {
          setNotice('请选中下方文案手动复制。');
        }
      } else {
        await Share.share({ message: card.shareText });
        setNotice('已打开系统分享面板。');
      }
      void api.track('share_card_copied', { kind: card.kind });
    } catch {
      setNotice('已取消分享。');
    }
  }

  return (
    <Modal visible={!!card} animationType="fade" transparent onRequestClose={onClose}>
      <View style={s.scrim}>
        <View style={s.dialog}>
          {card && (
            <>
              <LinearGradient colors={['#6d3b54', '#261d38']} style={s.poster}>
                <Text style={s.subtitle}>{card.subtitle}</Text>
                <Text style={s.title}>{card.title}</Text>
                <Text style={s.quoteEn}>{card.quoteEn}</Text>
                <Text style={s.quoteZh}>{card.quoteZh}</Text>
                <View style={s.footerRow}>
                  <Text style={s.brand}>NEXIS ✦ {card.companionName}</Text>
                  <Text style={s.code}>邀请码 {card.inviteCode}</Text>
                </View>
              </LinearGradient>
              {card.bonusHearts > 0 && (
                <Text style={s.mint}>今日首次生成分享卡，已奖励 ♥ +{card.bonusHearts}</Text>
              )}
              <Text selectable style={s.raw}>{card.shareText}</Text>
              {!!notice && <Text style={s.mint}>{notice}</Text>}
              <View style={s.actions}>
                <Pressable onPress={doShare} style={s.primary}>
                  <Text style={s.primaryText}>复制 / 分享卡片</Text>
                </Pressable>
                <Pressable onPress={() => { setNotice(''); onClose(); }} style={s.secondary}>
                  <Text style={s.secondaryText}>完成</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(6,4,14,0.75)', justifyContent: 'center', padding: 20 },
  dialog: { maxWidth: 460, width: '100%', alignSelf: 'center', backgroundColor: '#1f1a30', borderRadius: 24, padding: 18, gap: 12 },
  poster: { borderRadius: 18, padding: 20, gap: 10, borderWidth: 1, borderColor: '#ffcad055' },
  subtitle: { color: '#ffc3b5', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { color: '#fff5ee', fontSize: 22, fontWeight: '800', lineHeight: 29 },
  quoteEn: { color: '#fff4eb', fontSize: 16, lineHeight: 23, fontStyle: 'italic' },
  quoteZh: { color: '#e8dced', fontSize: 14, lineHeight: 21 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderColor: '#ffffff24' },
  brand: { color: '#ffb8bf', fontSize: 12, fontWeight: '700' },
  code: { color: '#a6e7cd', fontSize: 12, fontWeight: '700' },
  raw: { color: '#c8bcd8', fontSize: 12, lineHeight: 18, backgroundColor: '#2c253d', padding: 10, borderRadius: 12 },
  mint: { color: '#a6e7cd', fontSize: 13, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  primary: { flex: 1, backgroundColor: '#ffb2b7', borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: '#35142b', fontWeight: '700', fontSize: 14 },
  secondary: { backgroundColor: '#372e47', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 11, alignItems: 'center' },
  secondaryText: { color: '#f1def6', fontWeight: '600', fontSize: 14 },
});
