import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { CustomizationProfile, AvatarTemplate } from '../types/customization';
import { Portrait } from './Portrait';

const atlas = require('../../assets/companions.jpg');
const cells: Record<AvatarTemplate, number> = {
  kr_college: 0, jp_senior: 1, us_executive: 2,
  sunny_athlete: 3, artistic_musician: 4, gentle_researcher: 5,
};

// Each cell in the bundled atlas is 418 x 627. Keep hair and eyes visible when cropped.
export function Character({ profile }: { profile: CustomizationProfile }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const i = cells[profile.template];
  if (failed || i === undefined) return <Portrait profile={profile} />;
  const w = Math.max(size.width, size.height * 2 / 3) + 2;
  const h = w * 1.5;
  return (
    <View style={styles.crop} onLayout={e => {
      const { width, height } = e.nativeEvent.layout;
      setSize({ width, height });
    }}>
      {size.width > 0 && <Image source={atlas} onError={() => setFailed(true)} fadeDuration={0}
        style={{ position: 'absolute', width: w * 3, height: h * 2,
          left: -(i % 3) * w - (w - size.width) / 2,
          top: -Math.floor(i / 3) * h - (h - size.height) * 0.24 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  crop: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: '#3c3445' },
});
