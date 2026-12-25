import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme/theme';

export function HeartPoints({ value }: { value: number }) {
  return (
    <View style={styles.pill}>
      <View style={styles.dot} />
      <Text style={styles.value}>{value} 心动值</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  value: {
    color: colors.ink,
    fontWeight: '600',
    fontSize: 12,
  },
});
