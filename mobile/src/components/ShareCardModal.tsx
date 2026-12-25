import React, { useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { downloadPosterPng } from '../services/poster';
import { useAccount } from '../services/session';
import { ShareCard } from '../types/chat';

export function ShareCardModal({ card, onClose }: { card: ShareCard | null; onClose: () => void }) {
  const { api } = useAccount();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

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

  async function doDownload() {
    if (!card || saving) return;
    setSaving(true);
    try {
      const ok = await downloadPosterPng(card);
      if (ok) {
        setNotice('已生成 900×1200（3:4）小红书比例 PNG 海报并开始下载！');
        void api.track('share_poster_downloaded', { kind: card.kind });
      } else {
        setNotice('当前环境暂不支持直出 PNG，请使用「复制 / 分享卡片」。');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={!!card} animationType="fade" transparent onRequestClose={onClose}>
      <View style={s.scrim}>
        <View style={s.dialog}>
          {card && (
            <>
              <LinearGradient colors={['#6d3b54', '#261d38']} style={s.poster}>
                <View style={s.badgeRow}>
                  <Text style={s.rarity}>{card.rarityLabel || 'NEXIS 纪念卡'}</Text>
                  {!!card.lang && <Text style={s.langTag}>{card.lang === 'ja-JP' ? '日本語' : card.lang === 'ko-KR' ? '한국어' : 'English'}</Text>}
                </View>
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
                {Platform.OS === 'web' && (
                  <Pressable disabled={saving} onPress={doDownload} style={s.posterBtn}>
                    <Text style={s.posterBtnText}>{saving ? '导出中…' : '保存海报 PNG'}</Text>
                  </Pressable>
                )}
                <Pressable onPress={doShare} style={s.primary}>
                  <Text style={s.primaryText}>复制 / 分享</Text>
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
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rarity: { color: '#ffd6d1', fontSize: 11, fontWeight: '800', backgroundColor: '#ffffff1e', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 10 },
  langTag: { color: '#a6e7cd', fontSize: 11, fontWeight: '700' },
  subtitle: { color: '#ffc3b5', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  title: { color: '#fff5ee', fontSize: 22, fontWeight: '800', lineHeight: 29 },
  quoteEn: { color: '#fff4eb', fontSize: 16, lineHeight: 23, fontStyle: 'italic' },
  quoteZh: { color: '#e8dced', fontSize: 14, lineHeight: 21 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderColor: '#ffffff24' },
  brand: { color: '#ffb8bf', fontSize: 12, fontWeight: '700' },
  code: { color: '#a6e7cd', fontSize: 12, fontWeight: '700' },
  raw: { color: '#c8bcd8', fontSize: 12, lineHeight: 18, backgroundColor: '#2c253d', padding: 10, borderRadius: 12 },
  mint: { color: '#a6e7cd', fontSize: 13, textAlign: 'center' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  posterBtn: { flex: 1, minWidth: 120, backgroundColor: '#95e1cf', borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  posterBtnText: { color: '#14332a', fontWeight: '700', fontSize: 13 },
  primary: { flex: 1, minWidth: 100, backgroundColor: '#ffb2b7', borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: '#35142b', fontWeight: '700', fontSize: 13 },
  secondary: { backgroundColor: '#372e47', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' },
  secondaryText: { color: '#f1def6', fontWeight: '600', fontSize: 13 },
});
