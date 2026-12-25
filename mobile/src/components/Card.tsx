import React, { PropsWithChildren } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, shadows } from '../theme/theme';

type Tone = 'default' | 'subtle' | 'muted' | 'accent' | 'warm';
type Props = PropsWithChildren<{ glow?: boolean; tone?: Tone; style?: ViewStyle }>;

const toneStyles: Record<Tone, ViewStyle> = {
  default: { backgroundColor: colors.surface, borderColor: colors.border },
  subtle: { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
  muted: { backgroundColor: colors.surfaceMuted, borderColor: 'transparent' },
  accent: { backgroundColor: colors.surfaceAccent, borderColor: 'transparent' },
  warm: { backgroundColor: colors.surfaceWarm, borderColor: 'transparent' },
};

export function Card({ children, glow, tone = 'default', style }: Props) {
  return <View style={[styles.card, toneStyles[tone], glow && styles.selected, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    ...shadows.soft,
  },
  selected: {
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.surfaceSubtle,
  },
});
