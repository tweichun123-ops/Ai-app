import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme/theme';

export type MetricItem = {
  value: string | number;
  label: string;
};

// Zero-SVG rounded neutral metric bar inspired by sculpted editorial cards.
export function MetricStrip({ items }: { items: MetricItem[] }) {
  return (
    <View style={s.strip}>
      {items.map((item, idx) => (
        <React.Fragment key={`${item.label}-${idx}`}>
          {idx > 0 && <View style={s.divider} />}
          <View style={s.cell}>
            <Text style={s.value} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {item.value}
            </Text>
            <Text style={s.label} numberOfLines={1}>{item.label}</Text>
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 26,
    backgroundColor: colors.borderStrong,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    gap: 2,
  },
  value: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    color: colors.inkMuted,
  },
});
