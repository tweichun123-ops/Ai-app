import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { CustomizationProfile } from '../types/customization';

// Layered local illustration. Demo image URLs are intentionally non-resolving.
export function Portrait({ profile, outfit }: { profile: CustomizationProfile; outfit?: string }) {
  const { hairColor, bodyType, template } = profile;
  const hair = { black: '#272238', brown: '#623c3d', gold: '#ce8647' }[hairColor];
  const width = { slim: 0.88, fit: 1, broad: 1.15 }[bodyType];
  const sweater = outfit === 'sweater_first_snow';
  const suit = outfit === 'suit_midnight_date';
  const denim = outfit === 'jacket_star_denim';
  const coat = !outfit ? '#85465c' : sweater ? '#fff2dd' : suit ? '#343252' : denim ? '#416692' : '#292636';
  const glasses = template === 'gentle_researcher' || template === 'us_executive';
  const swept = template === 'us_executive' || template === 'sunny_athlete';
  const sky = suit ? '#9d93bd' : denim ? '#97bdd9' : '#f1b8ae';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 240 312" preserveAspectRatio="xMidYMid slice">
      <Rect width="240" height="312" fill={sky} />
      <Circle cx="120" cy="152" r="104" fill="#fff0d7" opacity={0.54} />
      <Path fill="#fff8ed" d="M185 27l3 9 9 3-9 3-3 9-3-9-9-3 9-3zM27 163l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM209 180l2 8 8 2-8 2-2 8-2-8-8-2 8-2z" />
      <Path fill="#e8a08b" d="M91 159h57l4 50 30 16-62 65-62-65 30-16z" />
      <Path fill="#ffccb1" d="M90 181l34 21 26-21 3 29 18 14-51 47-49-47 17-14z" />
      <G transform={`translate(120 0) scale(${width} 1) translate(-120 0)`}>
        <Path fill={coat} d="M-4 318l11-60q3-19 23-26l56-25 34 30 34-30 56 25q20 7 23 26l11 60z" />
        {!outfit ? (
          <Path d="M80 210q40 60 80 0" fill="none" stroke="#ba7080" strokeWidth="10" />
        ) : sweater ? (
          <>
            <Path d="M77 206q43 36 86 0" fill="none" stroke="#efd2b7" strokeWidth="22" />
            <Path d="M77 206q43 36 86 0M10 267h220M6 297h228" fill="none" stroke="#ce887d" strokeWidth="5" />
          </>
        ) : (
          <>
            <Path fill={suit || denim ? '#fff6eb' : '#433950'} d="M78 212l42 27 42-27-42 109z" />
            {suit && <Path fill="#94506b" d="M108 234h24l-7 15 10 48-15 25-15-25 10-48z" />}
            <Path fill={denim ? '#6e96b7' : '#484461'} d="M86 199l-38 33 20 6-16 13 63 66zM154 199l38 33-20 6 16 13-63 66z" />
            <Path stroke="#ead1ab" strokeWidth="2" d="M170 278l35-5" />
          </>
        )}
      </G>
      <Path fill={hair} d="M62 149Q31 85 75 52T174 56q32 20 4 97l-17 22H76z" />
      <Path fill="#efa38e" d="M66 127q-22-17-12 12t17 14M174 127q22-17 12 12t-17 14" />
      <Path fill="#ffd2b9" d="M63 111q1-50 57-50t57 50l-9 47q-3 15-41 36-7 4-14 0-38-21-41-36z" />
      <Path fill="#efac94" d="M64 118l7 38q1 17 45 40l-28-25-8-50z" opacity={0.58} />
      <Path fill={hair} d={swept
        ? 'M61 135Q25 78 63 50Q98 24 154 39L177 32L170 45Q208 64 176 135L158 78Q131 101 81 93Z'
        : 'M65 145Q45 119 52 83L39 91Q48 49 81 46L72 37Q115 22 148 41Q178 35 190 79L200 91L184 88L175 140L164 110Q136 97 139 72Q130 110 96 119L106 99Q87 113 74 111Z'} />
      <Path fill="#fff" opacity={0.12} d="M59 79q21-41 71-32-37 5-53 27l8-16zM145 51q24 4 32 34z" />
      {template === 'jp_senior' && <Path fill={hair} d="M91 70q-12 39-23 48 32-6 51-44z" />}
      {template === 'artistic_musician' && <Circle cx="58" cy="155" r="7" fill="none" stroke="#fff2ce" strokeWidth="3" />}
      {template === 'sunny_athlete' && <Path d="M58 91q50-28 123-10" stroke="#f6dcbd" fill="none" strokeWidth="10" />}
      {[0, 1].map(i => (
        <G key={i} transform={i ? 'translate(240 0) scale(-1 1)' : undefined}>
          <Path d="M80 120q13-6 27 0M82 130q13-5 24 1" stroke={hair} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <Circle cx="96" cy="132" r="5" fill="#372839" />
          <Circle cx="97" cy="130" r="1.6" fill="#fff8ec" />
          <Path d="M82 145l14 1" stroke="#f39486" strokeLinecap="round" strokeWidth="5" opacity={0.5} />
          {glasses && <Circle cx="94" cy="133" r="20" stroke="#544052" strokeWidth="2" fill="none" />}
        </G>
      ))}
      {glasses && <Path d="M114 132h12" stroke="#544052" strokeWidth="2" />}
      <Path d="M120 137l-4 12 6 1" fill="none" stroke="#d68d77" strokeWidth="1.8" />
      <Path d={profile.warmth >= 60 ? 'M107 162q13 9 26-1' : 'M110 164h20'} fill="none" stroke="#a45057" strokeLinecap="round" strokeWidth="2.4" />
    </Svg>
  );
}
