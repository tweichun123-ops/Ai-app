import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { applePress, colors, plainPress, radius, shadows } from '../theme/theme';

export type AppleButtonVariant =
  | 'filled'
  | 'tinted'
  | 'gray'
  | 'plain'
  | 'destructive'
  | 'premium';
export type AppleButtonSize = 'lg' | 'md' | 'sm';
export type AppleButtonShape = 'capsule' | 'rounded';

type ButtonProps = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: AppleButtonVariant;
  size?: AppleButtonSize;
  shape?: AppleButtonShape;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
};

export function AppleButton({
  title,
  onPress,
  disabled,
  variant = 'filled',
  size = 'md',
  shape = 'capsule',
  fullWidth = false,
  style,
  textStyle,
  accessibilityLabel,
}: ButtonProps) {
  const isPlain = variant === 'plain';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      disabled={disabled}
      onPress={onPress}
      hitSlop={isPlain ? 6 : undefined}
      style={({ pressed }) => [
        s.base,
        size === 'lg' && s.sizeLg,
        size === 'md' && s.sizeMd,
        size === 'sm' && s.sizeSm,
        !isPlain && (shape === 'capsule' ? s.capsule : size === 'lg' ? s.roundedLg : s.roundedMd),
        isPlain && s.plain,
        variant === 'filled' && s.filled,
        variant === 'tinted' && s.tinted,
        variant === 'gray' && s.gray,
        variant === 'destructive' && s.destructive,
        variant === 'premium' && s.premium,
        fullWidth && s.fullWidth,
        pressed && !disabled && (
          isPlain
            ? plainPress
            : [
                variant === 'filled' && s.filledPressed,
                variant === 'tinted' && s.tintedPressed,
                variant === 'gray' && s.grayPressed,
                variant === 'destructive' && s.destructivePressed,
                variant === 'premium' && s.premiumPressed,
                applePress,
              ]
        ),
        disabled && s.disabled,
        style,
      ]}
    >
      <Text
        numberOfLines={1}
        style={[
          s.labelBase,
          size === 'lg' && s.labelLg,
          size === 'md' && s.labelMd,
          size === 'sm' && s.labelSm,
          variant === 'filled' && s.labelFilled,
          variant === 'tinted' && s.labelTinted,
          variant === 'gray' && s.labelGray,
          variant === 'plain' && s.labelPlain,
          variant === 'destructive' && s.labelDestructive,
          variant === 'premium' && s.labelPremium,
          textStyle,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export type SegmentOption<T extends string> = {
  value: T;
  label: string;
  badge?: string;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[s.segmentTrack, style]} accessibilityRole="tablist">
      {options.map(option => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              s.segmentItem,
              active && s.segmentActive,
              pressed && !active && s.segmentPressed,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[s.segmentText, active && s.segmentTextActive]}
            >
              {option.label}
            </Text>
            {!!option.badge && (
              <Text
                numberOfLines={1}
                style={[s.segmentBadge, active && s.segmentBadgeActive]}
              >
                {option.badge}
              </Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
  sizeLg: {
    minHeight: 50,
    paddingHorizontal: 22,
  },
  sizeMd: {
    minHeight: 42,
    paddingHorizontal: 18,
  },
  sizeSm: {
    minHeight: 34,
    paddingHorizontal: 14,
  },
  capsule: {
    borderRadius: radius.pill,
  },
  roundedLg: {
    borderRadius: 14,
  },
  roundedMd: {
    borderRadius: 12,
  },
  filled: {
    backgroundColor: colors.primary,
    ...shadows.soft,
  },
  filledPressed: {
    backgroundColor: colors.primaryPressed,
  },
  tinted: {
    backgroundColor: colors.fillTinted,
  },
  tintedPressed: {
    backgroundColor: colors.fillTintedPressed,
  },
  gray: {
    backgroundColor: colors.fillGray,
  },
  grayPressed: {
    backgroundColor: colors.fillGrayPressed,
  },
  plain: {
    backgroundColor: 'transparent',
    minHeight: 34,
    paddingHorizontal: 6,
  },
  destructive: {
    backgroundColor: colors.fillDestructive,
  },
  destructivePressed: {
    backgroundColor: colors.fillDestructivePressed,
  },
  premium: {
    backgroundColor: colors.appleDark,
    borderWidth: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    ...shadows.soft,
  },
  premiumPressed: {
    backgroundColor: colors.appleDarkPressed,
  },
  labelBase: {
    fontWeight: '600',
    textAlign: 'center',
  },
  labelLg: {
    fontSize: 16,
    letterSpacing: -0.2,
  },
  labelMd: {
    fontSize: 14.5,
    letterSpacing: -0.15,
  },
  labelSm: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  labelFilled: {
    color: colors.inkInverse,
  },
  labelTinted: {
    color: colors.primaryText,
  },
  labelGray: {
    color: colors.ink,
  },
  labelPlain: {
    color: colors.primaryText,
    fontWeight: '500',
  },
  labelDestructive: {
    color: colors.danger,
  },
  labelPremium: {
    color: '#F5F5F7',
  },
  disabled: {
    opacity: 0.4,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.segmentedTrack,
    borderRadius: 11,
    padding: 3,
    gap: 2,
  },
  segmentItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 8.5,
    minHeight: 34,
    gap: 1,
  },
  segmentActive: {
    backgroundColor: colors.surface,
    borderWidth: 0.5,
    borderColor: 'rgba(0, 0, 0, 0.04)',
    ...shadows.segment,
  },
  segmentPressed: {
    opacity: 0.65,
  },
  segmentText: {
    color: colors.inkSecondary,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.1,
    fontVariant: ['tabular-nums'],
  },
  segmentTextActive: {
    color: colors.ink,
    fontWeight: '600',
  },
  segmentBadge: {
    color: colors.accentText,
    fontSize: 10,
    fontWeight: '600',
  },
  segmentBadgeActive: {
    color: colors.primaryText,
  },
});
