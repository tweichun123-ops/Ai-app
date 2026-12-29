import React, { useState } from 'react';
import { Image, Modal, Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { AppleButton } from './AppleButton';
import { shareOrDownloadPoster } from '../services/poster';
import { useAccount } from '../services/session';
import { posterLinenImage } from '../theme/assets';
import { colors, fonts, pressFeedback, radius, shadows } from '../theme/theme';
import { ShareCard } from '../types/chat';

function langLabel(lang?: ShareCard['lang']) {
  if (lang === 'ja-JP') return '日本語';
  if (lang === 'ko-KR') return '한국어';
  return 'English';
}

function badgeLabel(card: ShareCard) {
  return card.kind === 'weekly' ? '每周学习手记' : (card.rarityLabel || 'NEXIS 纪念卡');
}

function posterTitle(card: ShareCard) {
  return card.kind === 'weekly' && card.title.includes('战报') ? '本周陪伴与学习手记' : card.title;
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
            <AppleButton
              title="返回"
              variant="gray"
              size="sm"
              onPress={() => setFullscreen(false)}
              style={{ alignSelf: 'flex-end', backgroundColor: colors.surface }}
            />
            <View style={s.fullPoster}>
              <Image source={posterLinenImage} resizeMode="cover" accessible={false} style={s.bgImg} />
              <View pointerEvents="none" style={s.paperVeil} />
              <View style={s.fullInnerBorder}>
                <View style={s.badgeRow}>
                  <Text style={s.rarity}>{badgeLabel(card)}</Text>
                  <Text style={s.fullBrand}>NEXIS</Text>
                </View>
                <View style={s.fullCenter}>
                  <Text style={s.masthead}>NEXIS · EDITORIAL NOTE</Text>
                  {!!card.lang && <Text style={s.langTag}>{langLabel(card.lang)}</Text>}
                  <Text style={s.subtitle}>{card.subtitle}</Text>
                  <Text style={s.fullTitle}>{posterTitle(card)}</Text>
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
            </View>
          </View>
        ) : (
          <View style={s.dialog}>
            {card && (
              <>
                <View style={s.poster}>
                  <Image source={posterLinenImage} resizeMode="cover" accessible={false} style={s.bgImg} />
                  <View pointerEvents="none" style={s.paperVeil} />
                  <View style={s.posterContent}>
                    <View style={s.badgeRow}>
                      <Text style={s.rarity}>{badgeLabel(card)}</Text>
                      {!!card.lang && <Text style={s.langTag}>{langLabel(card.lang)}</Text>}
                    </View>
                    <Text style={s.subtitle}>{card.subtitle}</Text>
                    <Text style={s.title}>{posterTitle(card)}</Text>
                    <View style={s.accentBarSmall} />
                    <Text style={s.quoteEn}>{card.quoteEn}</Text>
                    <Text style={s.quoteZh}>{card.quoteZh}</Text>
                    <View style={s.footerRow}>
                      <Text style={s.brand}>NEXIS · {card.companionName}</Text>
                      <Text style={s.code}>邀请码 {card.inviteCode}</Text>
                    </View>
                  </View>
                </View>
                {card.bonusHearts > 0 && (
                  <Text style={s.mint}>今日首次生成分享卡，已奖励 +{card.bonusHearts} 心动值</Text>
                )}
                <Text selectable style={s.raw}>
                  {card.kind === 'weekly'
                    ? card.shareText.replace(/本周陪伴与外语战报/g, '本周陪伴与学习手记')
                    : card.shareText}
                </Text>
                {!!notice && <Text style={s.mint}>{notice}</Text>}
                <View style={s.actions}>
                  <AppleButton
                    title="3:4 全屏海报"
                    variant="gray"
                    size="md"
                    onPress={() => setFullscreen(true)}
                  />
                  {Platform.OS === 'web' && (
                    <AppleButton
                      title={saving ? '导出中…' : '保存 / 分享海报 PNG'}
                      variant="filled"
                      size="md"
                      disabled={saving}
                      onPress={doDownload}
                      style={{ flex: 1, minWidth: 150 }}
                    />
                  )}
                  <AppleButton
                    title="复制 / 分享"
                    variant="tinted"
                    size="md"
                    onPress={doShare}
                    style={{ flex: 1, minWidth: 108 }}
                  />
                  <AppleButton
                    title="完成"
                    variant="gray"
                    size="md"
                    onPress={closeModal}
                  />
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
  dialog: { maxWidth: 460, width: '100%', alignSelf: 'center', backgroundColor: colors.surface, borderRadius: radius.sheet, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.border, ...shadows.glow },
  poster: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.posterTop, borderWidth: 1, borderColor: colors.borderStrong },
  bgImg: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  paperVeil: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(250, 247, 248, 0.26)' },
  posterContent: { padding: 20, gap: 10 },
  fullscreenWrap: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 10 },
  fullscreenBack: { alignSelf: 'flex-end', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 7 },
  fullscreenBackText: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  fullPoster: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.posterTop, padding: 14, borderWidth: 1, borderColor: colors.borderStrong },
  fullInnerBorder: { flex: 1, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, padding: 20, justifyContent: 'space-between' },
  fullBrand: { fontFamily: fonts.serif, color: colors.inkSecondary, fontSize: 13, fontWeight: '600', letterSpacing: 2 },
  masthead: { color: colors.inkMuted, fontSize: 10, fontWeight: '600', letterSpacing: 1.6 },
  fullCenter: { gap: 10 },
  fullTitle: { fontFamily: fonts.serif, color: colors.ink, fontSize: 27, fontWeight: '600', lineHeight: 35, letterSpacing: 0.3 },
  accentBar: { width: 44, height: 2, borderRadius: 1, backgroundColor: colors.accent },
  accentBarSmall: { width: 32, height: 2, borderRadius: 1, backgroundColor: colors.accent },
  fullQuoteEn: { fontFamily: fonts.serif, color: colors.ink, fontSize: 17, lineHeight: 26, fontStyle: 'italic' },
  fullQuoteZh: { color: colors.inkSecondary, fontSize: 14, lineHeight: 22 },
  fullFooter: { gap: 12 },
  fullInviteBox: { backgroundColor: 'rgba(255, 255, 255, 0.92)', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 12, gap: 4 },
  fullInviteCode: { fontFamily: fonts.serif, color: colors.primary, fontSize: 17, fontWeight: '600', letterSpacing: 1.5 },
  fullInviteHint: { color: colors.inkSecondary, fontSize: 11 },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rarity: { color: colors.primaryText, fontSize: 11, fontWeight: '600', backgroundColor: 'rgba(247, 235, 240, 0.92)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, overflow: 'hidden' },
  langTag: { color: colors.inkSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  subtitle: { color: colors.accentText, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  title: { fontFamily: fonts.serif, color: colors.ink, fontSize: 22, fontWeight: '600', lineHeight: 29, letterSpacing: 0.2 },
  quoteEn: { fontFamily: fonts.serif, color: colors.ink, fontSize: 15, lineHeight: 23, fontStyle: 'italic' },
  quoteZh: { color: colors.inkSecondary, fontSize: 14, lineHeight: 21 },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderColor: colors.borderStrong },
  brand: { fontFamily: fonts.serif, color: colors.inkSecondary, fontSize: 12, fontWeight: '500', letterSpacing: 0.5 },
  code: { color: colors.primary, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  raw: { color: colors.inkSecondary, fontSize: 12, lineHeight: 18, backgroundColor: colors.surfaceMuted, padding: 10, borderRadius: radius.md },
  mint: { color: colors.primaryText, fontSize: 13, textAlign: 'center', fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  previewBtn: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11, alignItems: 'center' },
  previewBtnText: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  posterBtn: { flex: 1, minWidth: 130, backgroundColor: colors.primary, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  posterBtnPressed: { backgroundColor: colors.primaryPressed },
  posterBtnText: { color: colors.inkInverse, fontWeight: '600', fontSize: 13 },
  primary: { flex: 1, minWidth: 100, backgroundColor: colors.surfaceAccent, borderRadius: radius.md, paddingVertical: 11, alignItems: 'center' },
  primaryText: { color: colors.primaryText, fontWeight: '600', fontSize: 13 },
  secondary: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 11, alignItems: 'center' },
  secondaryText: { color: colors.inkSecondary, fontWeight: '600', fontSize: 13 },
  dim: { opacity: 0.5 },
});
