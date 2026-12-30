import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { sceneImages } from '../theme/assets';
import { colors } from '../theme/theme';
import type { SceneKey } from '../types/chat';

export function Scenery({
  scene,
  editorialTint = false,
  ratio = 2.2,
}: {
  scene: SceneKey;
  editorialTint?: boolean;
  ratio?: number;
}) {
  return (
    <View style={{ overflow: 'hidden', aspectRatio: ratio, width: '100%', backgroundColor: colors.surfaceMuted }}>
      <Image
        source={sceneImages[scene]}
        resizeMode="cover"
        accessible={false}
        style={s.img}
      />
      {editorialTint && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(250, 247, 248, 0.08)' }]} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  img: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
});

export function SceneBackdrop({ scene }: { scene?: SceneKey | null }) {
  if (!scene) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, width: '100%', alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 720 }}>
        <Scenery scene={scene} ratio={16 / 9} />
        <LinearGradient
          colors={['rgba(250,247,248,0.5)', 'rgba(250,247,248,0.88)', colors.bg]}
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  );
}
