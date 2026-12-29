import React, { useEffect, useId, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Asset } from 'expo-asset';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Image, Path, RadialGradient, Stop } from 'react-native-svg';
import { AvatarTemplate, CustomizationProfile } from '../types/customization';
import type { Mood } from '../types/chat';
import type { Mouth } from '../services/articulation';
import { colors } from '../theme/theme';
import { Portrait } from './Portrait';

function source(id: number) {
  return Platform.OS === 'web' ? Asset.fromModule(id).uri : id;
}
const faces = source(require('../../assets/companions.jpg'));
const backdrops: Record<AvatarTemplate, number | string> = {
  kr_college: source(require('../../assets/backdrop_kr_college.png')),
  jp_senior: source(require('../../assets/backdrop_jp_senior.png')),
  us_executive: source(require('../../assets/backdrop_us_executive.png')),
  sunny_athlete: source(require('../../assets/backdrop_sunny_athlete.png')),
  artistic_musician: source(require('../../assets/backdrop_artistic_musician.png')),
  gentle_researcher: source(require('../../assets/backdrop_gentle_researcher.png')),
};
const garments: Record<string, { img: number | string; scale: number; dy: number }> = {
  suit_midnight_date: { img: source(require('../../assets/wardrobe_suit.png')), scale: 0.86, dy: -8 },
  sweater_first_snow: { img: source(require('../../assets/wardrobe_sweater.png')), scale: 0.84, dy: -8 },
  shirt_ceo_black: { img: source(require('../../assets/wardrobe_shirt.png')), scale: 0.82, dy: 4 },
  jacket_star_denim: { img: source(require('../../assets/wardrobe_denim.png')), scale: 0.88, dy: -14 },
};

// Landmarks are in each portrait's own 418 x 627 coordinate system.
// The chin silhouette puts the jaw in front of the new collar.
type Rig = {
  cell: number; x: number; y: number; angle: number; eyes: [number, number][];
  skin: string; neck: number; jaw: string;
};
const rigs: Record<AvatarTemplate, Rig> = {
  kr_college: { cell: 0, x: 236, y: 254, angle: -8, eyes: [[185,181],[262,170]], skin: '#b37f6b', neck: 218,
    jaw: 'M118 212Q121 254 157 253Q172 280 218 307Q239 318 258 304Q299 269 306 233Q330 223 331 184' },
  jp_senior: { cell: 1, x: 226, y: 245, angle: -4, eyes: [[181,171],[259,168]], skin: '#bd8c7b', neck: 213,
    jaw: 'M108 190Q111 242 145 242Q157 273 209 299Q228 308 244 293Q283 260 292 229Q316 224 316 183' },
  us_executive: { cell: 2, x: 222, y: 256, angle: 5, eyes: [[190,174],[266,181]], skin: '#c49480', neck: 210,
    jaw: 'M119 173Q113 223 142 229Q156 269 201 301Q221 317 242 301Q280 266 290 239Q314 236 315 190' },
  sunny_athlete: { cell: 3, x: 229, y: 228, angle: -10, eyes: [[179,158],[255,150]], skin: '#b68371', neck: 220,
    jaw: 'M119 178Q116 228 151 238Q165 263 212 285Q239 296 263 277Q293 252 307 216Q330 209 325 163' },
  artistic_musician: { cell: 4, x: 227, y: 225, angle: -13, eyes: [[170,158],[249,140]], skin: '#ad7a69', neck: 226,
    jaw: 'M114 202Q124 244 158 237Q194 268 223 277Q249 283 269 259Q298 228 301 198Q334 190 320 154' },
  gentle_researcher: { cell: 5, x: 243, y: 249, angle: -11, eyes: [[186,175],[262,162]], skin: '#bc8870', neck: 230,
    jaw: 'M130 193Q126 239 164 240Q172 267 227 296Q250 311 272 287Q302 254 312 219Q340 218 332 164' },
};

function Outfit({ template, rig, code, id, broad }: { template: AvatarTemplate; rig: Rig; code: string; id: string; broad: number }) {
  const { img, scale, dy } = garments[code];
  const x = rig.neck;
  const collar = rig.y + dy;
  return <>
    <Defs>
      <RadialGradient id={id + 'shade'}>
        <Stop offset="0" stopColor="#4A2E22" stopOpacity={0.38} />
        <Stop offset="1" stopColor="#4A2E22" stopOpacity={0} />
      </RadialGradient>
    </Defs>
    <Image href={backdrops[template]} x={0} y={210} width={418} height={417} />
    <G transform={`translate(${x} ${collar}) scale(${scale * broad} ${scale}) translate(-314 0)`}>
      <Image href={img} x={0} y={0} width={627} height={627} />
    </G>
    <Ellipse cx={rig.x - 4} cy={rig.y + 54} rx={64} ry={30} fill={'url(#' + id + 'shade)'} />
  </>;
}

function Features({ rig, mouth, mood, listening, id }: {
  rig: Rig; mouth: Mouth; mood?: Mood | null; listening?: boolean; id: string;
}) {
  const joy = mood === 'happy';
  const gentle = !!mood && !joy;
  const spread = joy ? 1.1 : gentle ? 0.87 : 1;
  const [width, height] = { rest: [0,0], soft: [23,6], wide: [29,10], round: [16,15], open: [24,17] }[mouth];
  return <>
    <Defs>
      <RadialGradient id={id + 'rose'}>
        <Stop offset="0" stopColor="#ff7774" stopOpacity={joy ? 0.42 : 0.16} />
        <Stop offset="1" stopColor="#ff7774" stopOpacity={0} />
      </RadialGradient>
    </Defs>
    {rig.eyes.map(([x,y], i) => <G key={i} transform={`translate(${x} ${y}) rotate(${rig.angle})`}>
      {(joy || listening) && <Ellipse cx={i ? 11 : -11} cy={30} rx={35} ry={19} fill={'url(#' + id + 'rose)'} />}
      {(joy || gentle) && <Path d={joy ? 'M-18 6Q0 -2 18 5Q0 12 -18 6' : 'M-20 0Q-1 -12 20 0Q0 -5 -20 0'} fill={rig.skin} opacity={0.48} />}
      {listening && <Circle cx={-2} cy={-1} r={1.85} fill="#fff6e3" />}
    </G>)}
    <G transform={`translate(${rig.x} ${rig.y}) rotate(${rig.angle}) scale(${spread} 1)`}>
      {joy && <Path d="M-37 -5Q-33 1 -17 1M37 -5Q33 1 17 1" fill="none" stroke="#743334" opacity={0.75} strokeWidth={2.2} strokeLinecap="round" />}
      {height > 0 && <G transform={`scale(${width / 26} ${height / 20})`}>
        <Path d="M-26 0 Q-6 -13 0 -9Q13 -12 26 0Q-1 39 -26 0" fill="#9c4e4b" opacity={0.76} />
        <Path d="M-26 0 Q0 -10 26 0Q0 31 -26 0" fill="#462027" />
        <Path d="M-19 -1Q0 -8 19 -1Q0 5 -19 -1" fill="#e9c8bb" opacity={0.8} />
        <Path d="M-12 11Q1 5 13 11Q0 19 -12 11" fill="#c06c6b" />
        <Path d="M-12 15Q0 22 10 16" stroke="#efaf9e" strokeWidth={1.7} fill="none" />
      </G>}
    </G>
  </>;
}

type Props = { profile: CustomizationProfile; outfit?: string | null; mood?: Mood | null; mouth?: Mouth; listening?: boolean; still?: boolean };

export function Character({ profile, outfit, mood, mouth = 'rest', listening, still }: Props) {
  const rig = rigs[profile.template];
  const id = 'art' + useId().replace(/[^a-z0-9]/gi, '');
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [reduce, setReduce] = useState(false);
  const breath = useRef(new Animated.Value(0)).current;
  const tilt = useRef(new Animated.Value(0)).current;
  const animate = focused && active && !reduce && !still;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(on => { if (live) setReduce(on); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    const state = AppState.addEventListener('change', value => setActive(value === 'active'));
    return () => { live = false; motion.remove(); state.remove(); };
  }, []);
  useEffect(() => {
    if (!animate) return;
    const move = (toValue: number, duration: number) => Animated.timing(breath, {
      toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([move(1, 1880), move(0, 2530)]));
    loop.start();
    return () => { loop.stop(); breath.setValue(0); };
  }, [animate, breath]);
  useEffect(() => {
    const motion = Animated.timing(tilt, {
      toValue: !animate ? 0 : listening ? 1.35 : mood === 'happy' ? -0.85 : mood ? 0.9 : 0,
      duration: 320, useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [tilt, animate, listening, mood]);
  if (!rig) return <Portrait profile={profile} outfit={outfit ?? undefined} />;
  const broad = { slim: 0.976, fit: 1, broad: 1.045 }[profile.bodyType];
  const dressed = !!outfit && !!garments[outfit];
  return <View style={styles.crop}>
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [
      { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -0.65] }) },
      { scale: breath.interpolate({ inputRange: [0, 1], outputRange: [1.035, 1.044] }) },
      { rotate: tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-1deg', '1deg'] }) },
    ] }]}>
      <Svg width="100%" height="100%" viewBox="0 0 418 627" preserveAspectRatio="xMidYMin slice">
        <Image href={faces} x={-(rig.cell % 3) * 418} y={-Math.floor(rig.cell / 3) * 627} width={1254} height={1254} />
      </Svg>
      {dressed && <Animated.View style={[StyleSheet.absoluteFill, { transform: [
        { translateY: breath.interpolate({ inputRange: [0, 1], outputRange: [0, -1.4] }) },
      ] }]}>
        <Svg width="100%" height="100%" viewBox="0 0 418 627" preserveAspectRatio="xMidYMin slice">
          <Outfit template={profile.template} rig={rig} code={outfit} id={id} broad={broad} />
        </Svg>
      </Animated.View>}
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 418 627" preserveAspectRatio="xMidYMin slice">
          {dressed && <>
            <Defs>
              <ClipPath id={id + 'jaw'}><Path d={rig.jaw + ' V125H100Z'} /></ClipPath>
            </Defs>
            <G clipPath={'url(#' + id + 'jaw)'}>
              <Image href={faces} x={-(rig.cell % 3) * 418} y={-Math.floor(rig.cell / 3) * 627} width={1254} height={1254} />
            </G>
          </>}
          <Features rig={rig} mood={mood} listening={listening} id={id} mouth={animate ? mouth : 'rest'} />
        </Svg>
      </View>
    </Animated.View>
  </View>;
}
const styles = StyleSheet.create({
  crop: { width: '100%', height: '100%', overflow: 'hidden', backgroundColor: colors.portraitBg },
});
