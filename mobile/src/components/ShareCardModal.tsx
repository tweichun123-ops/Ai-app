import React, { useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { shareOrDownloadPoster } from '../services/poster';
import { useAccount } from '../services/session';
import { ShareCard } from '../types/chat';

function langLabel(lang?: ShareCard['lang']) {
  if (lang === 'ja-JP') return '日本語';
  if (lang === 'ko-KR') return '한국어';
  return 'English';
}

export function ShareCardModal({ card, onClose }: { card: ShareCard | null; onClose: () => void }) {
  const { api } = useAccount();
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  function closeModal() {
    setFullscreen(false);
    setNotice('');
    onClose();
  }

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
          return;
        }
      } else {
        const result = await Share.share({ title: card.title, message: card.shareText, url: card.shareUrl });
        if (result.action === Share.dismissedAction) return setNotice('已取消分享。');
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
      const mode = await shareOrDownloadPoster(card);
      if (mode === 'cancelled') {
        setNotice('已取消分享。');
      } else if (mode === 'shared') {
        setNotice('已调起系统海报分享面板！');
        void api.track('share_poster_downloaded', { kind: card.kind, mode });
      } else if (mode === 'downloaded') {
        setNotice('已生成 900×1200（3:4）小红书比例 PNG 海报并开始下载！');
        void api.track('share_poster_downloaded', { kind: card.kind, mode });
      } else {
        setNotice('当前环境暂不支持直出 PNG，可点击「3:4 全屏海报」直接截图。');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={!!card} animationType="fade" transparent onRequestClose={closeModal}>
      <View style={s.scrim}>
        {card && fullscreen ? (
          <View style={s.fullscreenWrap}>
            <Pressable onPress={() => setFullscreen(false)} style={s.fullscreenBack}>
              <Text style={s.fullscreenBackText}>✕ 返回</Text>
            </Pressable>
            <LinearGradient colors={['#5a2d49', '#2b1d3d', '#120f1e']} style={s.fullPoster}>
              <View style={s.fullInnerBorder}>
                <View style={s.badgeRow}>
                  <Text style={s.rarity}>{card.rarityLabel || 'NEXIS 纪念卡'}</Text>
                  <Text style={s.fullBrand}>NEXIS ✦</Text>
                </View>
                <View style={s.fullCenter}>
                  {!!card.lang && <Text style={s.langTag}>{langLabel(card.lang)}</Text>}
                  <Text style={s.subtitle}>{card.subtitle}</Text>
                  <Text style={s.fullTitle}>{card.title}</Text>
                  <View style={s.accentBar} />
                  <Text style={s.fullQuoteEn}>{card.quoteEn}</Text>
                  <Text style={s.fullQuoteZh}>{card.quoteZh}</Text>
                </View>
                <View style={s.fullFooter}>
                  <Text style={s.brand}>— {card.companionName} · Nexis 三语 AI 陪伴</Text>
                  <View style={s.fullInviteBox}>
                    <Text style={s.fullInviteCode}>邀请码  {card.inviteCode}</Text>
                    <Text style={s.fullInviteHint}>打开 Nexis 填写邀请码，双方各得 150 心动值</Text>
                  </View>
                </View>
              </View>
            </LinearGradient>
          </View>
        ) : (
          <View style={s.dialog}>
            {card && (
              <>
                <LinearGradient colors={['#6d3b54', '#261d38']} style={s.poster}>
                  <View style={s.badgeRow}>
                    <Text style={s.rarity}>{card.rarityLabel || 'NEXIS 纪念卡'}</Text>
                    {!!card.lang && <Text style={s.langTag}>{langLabel(card.lang)}</Text>}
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
                  <Pressable onPress={() => setFullscreen(true)} style={s.previewBtn}>
                    <Text style={s.previewBtnText}>3:4 全屏海报</Text>
                  </Pressable>
                  {Platform.OS === 'web' && (
                    <Pressable disabled={saving} onPress={doDownload} style={s.posterBtn}>
                      <Text style={s.posterBtnText}>{saving ? '导出中…' : '保存 / 分享海报 PNG'}</Text>
                    </Pressable>
                  )}
                  <Pressable onPress={doShare} style={s.primary}>
                    <Text style={s.primaryText}>复制 / 分享</Text>
                  </Pressable>
                  <Pressable onPress={closeModal} style={s.secondary}>
                    <Text style={s.secondaryText}>完成</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(6,4,14,0.85)', justifyContent: 'center', padding: 20 },
  dialog: { maxWidth: 460, width: '100%', alignSelf: 'center', backgroundColor: '#1f1a30', borderRadius: 24, padding: 18, gap: 12 },
  poster: { borderRadius: 18, padding: 20, gap: 10, borderWidth: 1, borderColor: '#ffcad055' },
  fullscreenWrap: { width: '100%', maxWidth: 420, alignSelf: 'center', position: 'relative' },
  fullscreenBack: { position: 'absolute', top: 12, right: 12, zIndex: 10, backgroundColor: 'rgba(18,15,30,0.72)', borderWidth: 1, borderColor: '#ffcad055', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  fullscreenBackText: { color: '#fff5ee', fontSize: 12, fontWeight: '700' },
  fullPoster: { width: '100%', aspectRatio: 3 / 4, borderRadius: 22, padding: 14, borderWidth: 1.5, borderColor: 'rgba(255,196,188,0.5)' },
  fullInnerBorder: { flex: 1, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,196,188,0.28)', padding: 20, justifyContent: 'space-between' },
  fullBrand: { color: '#ffb8bf', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  fullCenter: { gap: 10 },
  fullTitle: { color: '#fff5ee', fontSize: 28, fontWeight: '800', lineHeight: 36 },
  accentBar: { width: 48, height: 3, borderRadius: 2, backgroundColor: '#ff9baf' },
  fullQuoteEn: { color: '#fff4eb', fontSize: 18, lineHeight: 26, fontStyle: 'italic' },
  fullQuoteZh: { color: '#e5d6ee', fontSize: 15, lineHeight: 23 },
  fullFooter: { gap: 12 },
  fullInviteBox: { backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(166,231,205,0.5)', borderRadius: 12, padding: 12, gap: 4 },
  fullInviteCode: { color: '#a6e7cd', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  fullInviteHint: { color: '#efe5f5', fontSize: 11 },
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
  previewBtn: { backgroundColor: '#4c2c46', borderWidth: 1, borderColor: '#ffb8bb66', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center' },
  previewBtnText: { color: '#ffd9dc', fontWeight: '700', fontSize: 13 },
  posterBtn: { flex: 1, minWidth: 130, backgroundColor: '#95e1cf', borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  posterBtnText: { color: '#14332a', fontWeight: '700', fontSize: 13 },
  primary: { flex: 1, minWidth: 100, backgroundColor: '#ffb2b7', borderRadius: 18, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: '#35142b', fontWeight: '700', fontSize: 13 },
  secondary: { backgroundColor: '#372e47', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' },
  secondaryText: { color: '#f1def6', fontWeight: '600', fontSize: 13 },
});
