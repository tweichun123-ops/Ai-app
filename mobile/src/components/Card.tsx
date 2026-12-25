import React, { PropsWithChildren } from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius, shadows } from '../theme/theme';

type Props = PropsWithChildren<{ glow?: boolean; style?: ViewStyle }>;

export function Card({ children, glow, style }: Props) {
  return <View style={[styles.card, glow && styles.selected, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.soft,
  },
  selected: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
});
