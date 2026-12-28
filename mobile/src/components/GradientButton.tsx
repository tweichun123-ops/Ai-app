import React from 'react';
import { ViewStyle } from 'react-native';
import { AppleButton } from './AppleButton';

type Variant = 'primary' | 'secondary' | 'premium';

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: Variant;
  style?: ViewStyle;
};

export function GradientButton({ title, onPress, disabled, variant = 'primary', style }: Props) {
  const mappedVariant =
    variant === 'secondary' ? 'tinted' : variant === 'premium' ? 'premium' : 'filled';
  return (
    <AppleButton
      title={title}
      onPress={onPress}
      disabled={disabled}
      variant={mappedVariant}
      size="lg"
      shape="capsule"
      fullWidth
      style={style}
    />
  );
}
