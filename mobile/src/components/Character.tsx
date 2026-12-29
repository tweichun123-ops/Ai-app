import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, ImageSourcePropType, LayoutChangeEvent, Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { AvatarTemplate, CustomizationProfile } from '../types/customization';
import type { Mood } from '../types/chat';
import type { Mouth } from '../services/articulation';
import { colors } from '../theme/theme';
import { Portrait } from './Portrait';

const faces: ImageSourcePropType = require('../../assets/companions.jpg');
const backdrops: Record<AvatarTemplate, ImageSourcePropType> = {
  kr_college: require('../../assets/backdrop_kr_college.png'),
  jp_senior: require('../../assets/backdrop_jp_senior.png'),
  us_executive: require('../../assets/backdrop_us_executive.png'),
  sunny_athlete: require('../../assets/backdrop_sunny_athlete.png'),
  artistic_musician: require('../../assets/backdrop_artistic_musician.png'),
  gentle_researcher: require('../../assets/backdrop_gentle_researcher.png'),
};
const heads: Record<AvatarTemplate, ImageSourcePropType> = {
  kr_college: require('../../assets/head_kr_college.png'),
  jp_senior: require('../../assets/head_jp_senior.png'),
  us_executive: require('../../assets/head_us_executive.png'),
  sunny_athlete: require('../../assets/head_sunny_athlete.png'),
  artistic_musician: require('../../assets/head_artistic_musician.png'),
  gentle_researcher: require('../../assets/head_gentle_researcher.png'),
};
const garments: Record<string, { img: ImageSourcePropType; scale: number; dy: number }> = {
  suit_midnight_date: { img: require('../../assets/wardrobe_suit.png'), scale: 0.86, dy: -8 },
  sweater_first_snow: { img: require('../../assets/wardrobe_sweater.png'), scale: 0.84, dy: -8 },
  shirt_ceo_black: { img: require('../../assets/wardrobe_shirt.png'), scale: 0.82, dy: 4 },
  jacket_star_denim: { img: require('../../assets/wardrobe_denim.png'), scale: 0.88, dy: -14 },
};

// Landmarks are in each portrait's own 418 x 627 coordinate system.
type Rig = {
  cell: number;
  y: number;
  neck: number;
};
const rigs: Record<AvatarTemplate, Rig> = {
  kr_college: { cell: 0, y: 254, neck: 218 },
  jp_senior: { cell: 1, y: 245, neck: 213 },
  us_executive: { cell: 2, y: 256, neck: 210 },
  sunny_athlete: { cell: 3, y: 228, neck: 220 },
  artistic_musician: { cell: 4, y: 225, neck: 226 },
  gentle_researcher: { cell: 5, y: 249, neck: 230 },
};

type Props = {
  profile: CustomizationProfile;
  outfit?: string | null;
  mood?: Mood | null;
  mouth?: Mouth;
  listening?: boolean;
  still?: boolean;
};

export function Character({ profile, outfit, mood, mouth = 'rest', listening, still }: Props) {
  const rig = rigs[profile.template];
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [reduce, setReduce] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const breath = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const outfitFade = useRef(new Animated.Value(1)).current;
  const voicePulse = useRef(new Animated.Value(0)).current;
  const lastOutfit = useRef(outfit);
  const animate = focused && active && !reduce && !still;

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(on => { if (live) setReduce(on); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    const state = AppState.addEventListener('change', value => setActive(value === 'active'));
    return () => { live = false; motion.remove(); state.remove(); };
  }, []);

  useEffect(() => {
    if (!animate) {
      breath.setValue(0);
      return;
    }
    const move = (toValue: number, duration: number) => Animated.timing(breath, {
      toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([move(1, 1880), move(0, 2530)]));
    loop.start();
    return () => { loop.stop(); breath.setValue(0); };
  }, [animate, breath]);

  useEffect(() => {
    const motion = Animated.timing(tilt, {
      toValue: !animate ? 0 : listening ? 1.15 : mood === 'happy' ? -0.75 : mood ? 0.75 : 0,
      duration: 320, useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [tilt, animate, listening, mood]);

  useEffect(() => {
    if (lastOutfit.current === outfit) return;
    lastOutfit.current = outfit;
    if (reduce) {
      outfitFade.setValue(1);
      return;
    }
    outfitFade.setValue(0.55);
    const anim = Animated.timing(outfitFade, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    anim.start();
    return () => anim.stop();
  }, [outfit, reduce, outfitFade]);

  const voicing = !!listening || mouth !== 'rest';
  useEffect(() => {
    if (!voicing || !animate) {
      voicePulse.stopAnimation();
      voicePulse.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(voicePulse, { toValue: 1, duration: 720, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web', isInteraction: false }),
      Animated.timing(voicePulse, { toValue: 0, duration: 720, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web', isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [voicing, animate, voicePulse]);

  if (!rig) return <Portrait profile={profile} outfit={outfit ?? undefined} />;

  const broad = { slim: 0.976, fit: 1, broad: 1.045 }[profile.bodyType];
  const garment = outfit ? garments[outfit] : undefined;
  const dressed = !!garment;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (Math.abs(w - box.w) > 0.5 || Math.abs(h - box.h) > 0.5) {
      setBox({ w, h });
    }
  };

  // Match xMidYMin slice geometry in pure View/Image coordinates.
  const ready = box.w > 0 && box.h > 0;
  const k = ready ? Math.max(box.w / 418, box.h / 627) : 1;
  const stageW = 418 * k;
  const stageH = 627 * k;
  const offsetX = ready ? (box.w - stageW) / 2 : 0;

  return (
    <View style={styles.crop} onLayout={onLayout}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: [
              { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -0.65] }) },
              {
                scale: breath.interpolate({
                  inputRange: [0, 1],
                  outputRange: voicing ? [1.04, 1.052] : [1.035, 1.044],
                }),
              },
              { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-1deg', '1deg'] }) },
            ],
          },
        ]}
      >
        {!ready ? (
          <Image
            source={faces}
            accessible={false}
            resizeMode="stretch"
            style={{
              position: 'absolute',
              width: '300%',
              height: '200%',
              left: `${-(rig.cell % 3) * 100}%`,
              top: rig.cell >= 3 ? '-100%' : '0%',
            }}
          />
        ) : (
          <View style={{ position: 'absolute', left: offsetX, top: 0, width: stageW, height: stageH }}>
            <Image
              source={faces}
              accessible={false}
              resizeMode="stretch"
              style={{
                position: 'absolute',
                left: -(rig.cell % 3) * stageW,
                top: -Math.floor(rig.cell / 3) * stageH,
                width: stageW * 3,
                height: stageH * 2,
              }}
            />
            {dressed && garment && (
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    opacity: outfitFade,
                    transform: [{ translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -1.4] }) }],
                  },
                ]}
              >
                <Image
                  source={backdrops[profile.template]}
                  accessible={false}
                  resizeMode="stretch"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: (210 / 627) * stageH,
                    width: stageW,
                    height: (417 / 627) * stageH,
                  }}
                />
                <Image
                  source={garment.img}
                  accessible={false}
                  resizeMode="stretch"
                  style={{
                    position: 'absolute',
                    left: ((rig.neck - 314 * garment.scale * broad) / 418) * stageW,
                    top: ((rig.y + garment.dy) / 627) * stageH,
                    width: ((627 * garment.scale * broad) / 418) * stageW,
                    height: ((627 * garment.scale) / 627) * stageH,
                  }}
                />
              </Animated.View>
            )}
            {dressed && (
              <Image
                source={heads[profile.template]}
                accessible={false}
                resizeMode="stretch"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: stageW,
                  height: (360 / 627) * stageH,
                }}
              />
            )}
          </View>
        )}
      </Animated.View>
      {voicing && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.voiceRing,
            {
              opacity: voicePulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.9] }),
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  crop: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: colors.portraitBg },
  voiceRing: {
    borderWidth: 2,
    borderColor: 'rgba(181, 86, 117, 0.34)',
  },
});
