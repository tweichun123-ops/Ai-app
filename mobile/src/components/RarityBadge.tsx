import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, rarityLabels } from '../theme/theme';

type Rarity = 'common' | 'rare' | 'ssr';

export function RarityBadge({ rarity }: { rarity: Rarity }) {
  return (
    <View style={[styles.base, { backgroundColor: colors.rarityBg[rarity] }]}>
      <Text style={[styles.text, { color: colors.rarity[rarity] }]}>{rarityLabels[rarity]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  text: {
    fontWeight: '600',
    fontSize: 11,
    letterSpacing: 0.3,
  },
});
