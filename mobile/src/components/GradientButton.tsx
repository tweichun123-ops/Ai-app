import React from 'react';
import { Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { colors, radius } from '../theme/theme';

type Variant = 'primary' | 'secondary' | 'premium';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: Variant;
  style?: ViewStyle;
};

export function GradientButton({ title, onPress, disabled, variant = 'primary', style }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'premium' && styles.premium,
        pressed && !disabled && (variant === 'primary' ? styles.primaryPressed : styles.pressed),
        pressed && !disabled && styles.scalePressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.title,
          variant === 'secondary' && styles.titleSecondary,
          variant === 'premium' && styles.titlePremium,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  premium: {
    backgroundColor: colors.darkSurface,
    borderWidth: 1,
    borderColor: colors.darkAccentBorder,
  },
  title: {
    color: colors.inkInverse,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  titleSecondary: {
    color: colors.ink,
  },
  titlePremium: {
    color: colors.darkText,
  },
  pressed: {
    opacity: 0.84,
  },
  scalePressed: {
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
