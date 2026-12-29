import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { CustomizationProfile } from '../types/customization';
import { colors } from '../theme/theme';

const faces = require('../../assets/companions.jpg');

// Zero-SVG fallback portrait rendering cell 0 of companions.jpg.
export function Portrait(_props: { profile: CustomizationProfile; outfit?: string }) {
  return (
    <View style={styles.crop}>
      <Image
        source={faces}
        accessible={false}
        resizeMode="stretch"
        style={styles.sheet}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  crop: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    backgroundColor: colors.portraitBg,
  },
  sheet: {
    position: 'absolute',
    width: '300%',
    height: '200%',
    left: '0%',
    top: '0%',
  },
});
