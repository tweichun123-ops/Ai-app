import React, { useState } from 'react';
import { Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { shareOrDownloadPoster } from '../services/poster';
import { useAccount } from '../services/session';
import { colors, radius, shadows } from '../theme/theme';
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
        }
      } else {
        await Share.share({ title: card.title, message: card.shareText, url: card.shareUrl });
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
      if (mode === 'shared') {
        setNotice('已调起系统海报分享面板。');
        void api.track('share_poster_downloaded', { kind: card.kind, mode });
      } else if (mode === 'downloaded') {
        setNotice('已生成 900×1200（3:4）PNG 海报并开始下载。');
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
              <Text style={s.fullscreenBackText}>返回</Text>
            </Pressable>
            <LinearGradient colors={['#FAF7F2', '#F2ECE2']} style={s.fullPoster}>
              <View style={s.fullInnerBorder}>
                <View style={s.badgeRow}>
                  <Text style={s.rarity}>{card.rarityLabel || 'NEXIS 纪念卡'}</Text>
                  <Text style={s.fullBrand}>NEXIS</Text>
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
                  <Text style={s.brand}>— {card.companionName} · Nexis 三语陪伴</Text>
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
                <LinearGradient colors={['#FAF7F2', '#F2ECE2']} style={s.poster}>
                  <View style={s.badgeRow}>
                    <Text style={s.rarity}>{card.rarityLabel || 'NEXIS 纪念卡'}</Text>
                    {!!card.lang && <Text style={s.langTag}>{langLabel(card.lang)}</Text>}
                  </View>
                  <Text style={s.subtitle}>{card.subtitle}</Text>
                  <Text style={s.title}>{card.title}</Text>
                  <Text style={s.quoteEn}>{card.quoteEn}</Text>
                  <Text style={s.quoteZh}>{card.quoteZh}</Text>
                  <View style={s.footerRow}>
                    <Text style={s.brand}>NEXIS · {card.companionName}</Text>
                    <Text style={s.code}>邀请码 {card.inviteCode}</Text>
                  </View>
                </LinearGradient>
                {card.bonusHearts > 0 && (
                  <Text style={s.mint}>今日首次生成分享卡，已奖励 +{card.bonusHearts} 心动值</Text>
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
  scrim: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', padding: 20 },
  dialog: { maxWidth: 460, width: '100%', alignSelf: 'center', backgroundColor: colors.surface, borderRadius: radius.xl, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.border, ...shadows.glow },
  poster: { borderRadius: radius.lg, padding: 20, gap: 10, borderWidth: 1, borderColor: colors.borderStrong },
  fullscreenWrap: { width: '100%', maxWidth: 420, alignSelf: 'center', position: 'relative' },
  fullscreenBack: { position: 'absolute', top: 14, right: 14, zIndex: 10, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 },
  fullscreenBackText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  fullPoster: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.xl, padding: 14, borderWidth: 1.5, borderColor: colors.borderStrong },
  fullInnerBorder: { flex: 1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: 20, justifyContent: 'space-between' },
  fullBrand: { color: colors.inkSecondary, fontSize: 12, fontWeight: '600', letterSpacing: 1.5 },
  fullCenter: { gap: 10 },
  fullTitle: { color: colors.ink, fontSize: 27, fontWeight: '700', lineHeight: 35 },
  accentBar: { width: 44, height: 3, borderRadius: 2, backgroundColor: colors.accent },
  fullQuoteEn: { color: colors.ink, fontSize: 17, lineHeight: 25, fontStyle: 'italic' },
  fullQuoteZh: { color: colors.inkSecondary, fontSize: 14, lineHeight: 22 },
  fullFooter: { gap: 12 },
  fullInviteBox: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, padding: 12, gap: 4 },
  fullInviteCode: { color: colors.primary, fontSize: 16, fontWeight: '700', letterSpacing: 1 },
  fullInviteHint: { color: colors.inkSecondary, fontSize: 11 },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rarity: { color: colors.primaryText, fontSize: 11, fontWeight: '600', backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.sm },
  langTag: { color: colors.inkSecondary, fontSize: 11, fontWeight: '600' },
  subtitle: { color: colors.accentText, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  title: { color: colors.ink, fontSize: 21, fontWeight: '700', lineHeight: 28 },
  quoteEn: { color: colors.ink, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },
  quoteZh: { color: colors.inkSecondary, fontSize: 14, lineHeight: 21 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderColor: colors.border },
  brand: { color: colors.inkSecondary, fontSize: 12, fontWeight: '500' },
  code: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  raw: { color: colors.inkSecondary, fontSize: 12, lineHeight: 18, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  mint: { color: colors.primaryText, fontSize: 13, textAlign: 'center', fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  previewBtn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center' },
  previewBtnText: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  posterBtn: { flex: 1, minWidth: 130, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  posterBtnText: { color: colors.inkInverse, fontWeight: '600', fontSize: 13 },
  primary: { flex: 1, minWidth: 100, backgroundColor: colors.surfaceAccent, borderWidth: 1, borderColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: colors.primaryText, fontWeight: '600', fontSize: 13 },
  secondary: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' },
  secondaryText: { color: colors.inkSecondary, fontWeight: '600', fontSize: 13 },
});
