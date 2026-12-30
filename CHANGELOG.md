# Changelog

## [0.6.0] - 2026-12-29

### Added
- **Long-Term Bidirectional Nurturing & Non-Linear Living World v1 (`docs/bidirectional-nurturing-architecture.md`)**:
  - Added [`backend/bond.py`](backend/bond.py) with 3 infinite repeating ritual tracks (`lang_spark`, `slow_life`, `growth_sprint`, 3 check-ins per cycle with rollover and `+15` daily / `+25` cycle awards), 3-axis user growth telemetry (`表达力` / `陪伴节奏` / `共鸣度`), dynamic companion climate (`松弛同频` / `并肩推进` / `温柔倾听` / `默契共振` + live `mirrorNote` injected into chat context), and 6 non-PII `SEED_ECHOES` (2 EN / 2 JA / 2 KO).
  - Added `community_echoes` and `echo_resonances` tables in [`backend/storage.py`](backend/storage.py), `GET /api/mutual/echoes` and `POST /api/mutual/echoes/resonate` routes in [`backend/demo_server.py`](backend/demo_server.py) (with `\d{7,}` → `***` scrubbing on opt-in anonymous square shares), and `mutual_ritual_completed` retention tracking in [`backend/analytics.py`](backend/analytics.py).
  - Added zero-SVG [`MutualBondPanel.tsx`](mobile/src/components/MutualBondPanel.tsx) (`MutualLink` summary + 3-column `MetricStrip`, climate note, repeating ritual tracker, companion echo TTS, and EN/JA/KO `同频微光广场`) integrated into [`JourneyScreen.tsx`](mobile/src/screens/JourneyScreen.tsx) and [`Timeline.tsx`](mobile/src/components/Timeline.tsx) (`mutual: '双向约定 · 回声'`).
- **CI Workflow & Regression Suite**: Added [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (backend tests, 4 static audits, packaging verification, mobile `typecheck` & `expo export`) and [`backend/test_audit_and_mutual.py`](backend/test_audit_and_mutual.py).

### Security & Fixed
- **Backend Audit Hardening (P0–P2)**:
  - Wrapped `award`, `spend`, `subscribe`, `unlock_outfit`, `redeem_referral`, `buy_streak_freeze`, and `claim_checkin` in [`backend/economy.py`](backend/economy.py) inside atomic `storage.transaction()` blocks using conditional updates and `INSERT OR IGNORE` row checks; cached SQLite schema DDL per `(resolved_path, inode)` in [`backend/storage.py`](backend/storage.py) with `NEXIS_DB_PATH` fallback.
  - Added `MAX_REQUEST_BODY_BYTES = 64 * 1024` (HTTP 413), strict `Content-Length` validation (HTTP 400), `STATE_LOCK` protection on shared dicts, `len(phone) != 11` enforcement, and `_dashboard_allowed()` (`403` unless `NEXIS_DEMO_DASHBOARD=1`, `NEXIS_DEMO_OTP=1`, or matching `X-Admin-Key`) in [`backend/demo_server.py`](backend/demo_server.py).
- **JA/KO Multilingual Closure**: Generalized `coach.py` (`MOOD_REPLIES_JA`, `MOOD_REPLIES_KO`, `correction_for_lang`, `HAS_TARGET_SCRIPT_RE`), `chat.py` (`FOREIGN_SCRIPT_RE` awarding `+1` script bonus for EN/JA/KO), `demo_server.py` (5 Korean vocab entries), and `ChatScreen.tsx` (language-aware starters, topics, and bond copy).
- **Frontend Audit Polish & Cleanup**: Fixed `CustomizationWizardScreen.tsx` single unified scroll on narrow screens (`narrowScroll`), fixed `WardrobeScreen.tsx` layout-triggered refetch loop, deduplicated `session.tsx` initial load, harmonized remaining warm-ivory `rgba(248,246,242)`/`rgba(250,247,242)` tints to blush-rose `rgba(250,247,248)` (`Scenery.tsx`, `Collection.tsx`, `poster.ts`), replaced `StudyPanel` legacy stat boxes with `MetricStrip`, switched `Timeline`/`Reminders` active chips to `colors.appleDark`, removed unused `StyleSheet` keys and dead files (`RarityBadge.tsx`, stray `./app`), and completely uninstalled `react-native-svg`.
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.5.0` to `0.6.0`.

## [0.5.0] - 2026-12-28

### Added
- **Sculpted Blush-Rose Full-App Polish (`SubscriptionScreen`, `CustomizationWizardScreen`, secondary modals)**:
  - Redesigned [`SubscriptionScreen.tsx`](mobile/src/screens/SubscriptionScreen.tsx) with a full-bleed `vipBannerImage` hero, safe-area floating frosted circular `‹` back button and `HeartPoints` pill, overlapping curved white bottom sheet (`borderTopLeftRadius`/`RightRadius: 30`), blush eyebrow pill, 3-column [`MetricStrip`](mobile/src/components/MetricStrip.tsx), borderless tonal plan cards (dusty rose-plum selected border, obsidian border for `eternal_vow`), and `AppleButton` CTAs.
  - Upgraded [`CustomizationWizardScreen.tsx`](mobile/src/screens/CustomizationWizardScreen.tsx) with a frosted circular `‹` back button, Apple fade+rise step transitions (respecting Reduce Motion), obsidian `ChoicePill` active chips, slim `4px` dusty-rose trait progress bars in `MetricRow`, and a 4-column `MetricStrip` in the preview card.
  - Polished [`GrowthModal.tsx`](mobile/src/components/GrowthModal.tsx) (3-column `MetricStrip` at top of `每日计划`, borderless `radius.xl` cards with soft elevation), [`ShareCardModal.tsx`](mobile/src/components/ShareCardModal.tsx) (`radius.sheet` dialog and blush-alabaster veil/badge tints), [`LifePanel.tsx`](mobile/src/components/LifePanel.tsx) (blush-alabaster stationery veil), [`GrowthDashboardPanel.tsx`](mobile/src/components/GrowthDashboardPanel.tsx), and [`Collection.tsx`](mobile/src/components/Collection.tsx) (obsidian active filter chips and blush-alabaster rarity pills).
- **Apple Micro-Interactions**:
  - [`LoginScreen.tsx`](mobile/src/screens/LoginScreen.tsx): Smooth card cross-fade/scale transition (`200ms` cubic ease-out, Reduce Motion aware) when switching companion or language, plus a 4-bar animated dusty-rose voice waveform alongside `停止试听`.
  - [`WardrobeScreen.tsx`](mobile/src/screens/WardrobeScreen.tsx): Non-clipped 4-column circular lookbook swatch row when displaying up to 4 items without a reset slide, eliminating the right-edge clip at `390px`.
  - [`ChatScreen.tsx`](mobile/src/screens/ChatScreen.tsx): Miniature 4-bar white waveform inside the dusty-rose `语音通话` action button and an iOS grabber handle + `radius.sheet` / `shadows.sheet` on the modal bottom sheet.

### Changed
- **Re-Harmonized Brand Icon (`icon.png` / `favicon.png`)**: Preserved 100% of Banana3 letterpress paper grain and debossed relief while re-tinting the sage `N` to obsidian charcoal (`#242024`), terracotta dot to dusty rose-plum (`#B55675`), and paper base to blush-alabaster (`#FAF7F8`).
- **Unified Navigation Chevrons & Cleanup**: Replaced all remaining legacy `←` back arrows (`CustomizationWizardScreen`, `LifePanel`, `GrowthDashboardPanel`) with `‹` (`plainPress` / frosted circle) and removed unused `pressFeedback` import in `VoiceCallScreen.tsx`.
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.4.0` to `0.5.0`.

## [0.4.0] - 2026-12-28

### Added
- **Sculpted Blush-Rose Apple Editorial Design System**: Adopted the sculpted overlapping sheet architecture (Ref 2) paired with the luminous blush-alabaster & muted dusty rose-plum palette (Ref 1: `#FAF7F8` canvas, `#B55675` dusty rose-plum primary, `#8F3B58` primary text, `#18181B` obsidian active pills & floating dock). Added `heroWashTop`/`heroWashBottom`, `radius.sheet`/`radius.dock`, and `shadows.sheet`/`shadows.dock` tokens in `mobile/src/theme/theme.ts`, and synced `mobile/app.json` and `mobile/src/services/poster.ts`.
- **Reusable Zero-SVG `MetricStrip` & `SculptedDock`**: Added [`MetricStrip.tsx`](mobile/src/components/MetricStrip.tsx) (rounded neutral 3/4-column metric bar with hairline dividers and tabular numerals) and [`SculptedDock.tsx`](mobile/src/components/SculptedDock.tsx) (floating obsidian capsule dock with dusty-rose active pill).
- **Swipeable Wardrobe Try-On Carousel & Smooth Apple Voice Cut-In**:
  - Redesigned `WardrobeScreen.tsx` with a horizontal paging `Animated.ScrollView` try-on carousel (interpolated scale/opacity glide, translucent left/right chevrons, expanding Apple pill pagination dots), overlapping curved white bottom sheet, 3-column spec strip, circular `64×64` lookbook thumbnail selector, and floating `SculptedDock`.
  - Redesigned `OutfitDetailScreen.tsx` with a full-bleed hero portrait, frosted circular back button, overlapping curved white sheet, and `MetricStrip`.
  - Upgraded `VoiceCallScreen.tsx` with `fade_from_bottom` stack transition (`AppNavigator.tsx`), choreographed spring entrance & exit animations (respecting Reduce Motion), zero-SVG concentric pulsing dusty-rose voice aura rings, 5-bar animated acoustic waveform, and frosted bottom control sheet.
  - Added blush-mist hero wash and obsidian active pills to `LoginScreen.tsx`, solid dusty-rose `语音通话` button in `ChatScreen.tsx`, and 4-column `MetricStrip` + `SculptedDock` to `JourneyScreen.tsx`.

### Changed
- **Zero-SVG Production Code**: Replaced the last two `react-native-svg` components ([`Character.tsx`](mobile/src/components/Character.tsx) and [`Portrait.tsx`](mobile/src/components/Portrait.tsx)) with pure React Native `View` / `Image` / `Animated.View` layering and 6 pre-masked feathered head cutouts (`mobile/assets/head_*.png`, `418×360`) with baked soft chin cast shadows and smooth `outfitFade` transitions (`rg "react-native-svg|<Svg" mobile/src/` → 0 matches).
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.3.1` to `0.4.0`.

## [0.3.1] - 2026-12-28

### Changed
- **Banana3 Full Redraw of `careers.jpg`**: Redrew all 6 career editorial portraits (`1254×1254` 3×2 sheet) via dual-reference img2img preserving exact facial identity from `companions.jpg` and props from the career scenes in unified Contax T2 / Kodak Portra 400 35mm film photography; completely eliminated the musician's purple stage spotlights and the researcher's glowing CGI Milky Way galaxy.
- **Banana3 Split Transparent `wardrobe_*.png` & Seamless `Character.tsx` Try-On**: Replaced legacy `wardrobe.jpg` with 4 separate skin-matched `512×512` alpha-transparent RGBA PNGs (`wardrobe_suit.png`, `wardrobe_sweater.png`, `wardrobe_shirt.png`, `wardrobe_denim.png`) matching the matte fabrics of `outfit_suit/sweater/shirt/denim.jpg` (removed crescent moon lapel pin, tie bar, diamond pendant necklace, denim star embroidery, and glossy purple rim lighting) with realistically slim centered necks and zero sprite-sheet bleed. Added 6 per-companion shallow-DOF room-continuation backdrops (`backdrop_*.png`, `418×417`) preserving bookshelves, sunlit windows, cherry blossoms, studios, and conservatories seamlessly behind the shoulders while erasing the original neck/shoulders. Simplified `Outfit` compositing in `Character.tsx` and removed flat SVG blink eyelid overlays over the photorealistic 35mm film portraits.
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.3.0` to `0.3.1`.

## [0.3.0] - 2026-12-28

### Added
- **Apple HIG Button & Segmented Control System**: Added canonical [`AppleButton.tsx`](mobile/src/components/AppleButton.tsx) (`filled`, `tinted`, `gray`, `plain`, `destructive`, `premium` variants; capsule/rounded shapes; `lg`/`md`/`sm` sizing; `scale: 0.975` tactile press feedback) and Apple-style `SegmentedControl` with elevated white thumb. Added semantic fill tokens (`fillTinted`, `fillGray`, `fillDestructive`, `segmentedTrack`, `appleDark`, `applePress`, `plainPress`, `shadows.segment`) to `mobile/src/theme/theme.ts`.

### Changed
- **Banana3 35mm Editorial Asset Redraw (11/12 generated + 1 color-graded)**:
  - Redrew all 6 companion portraits in `mobile/assets/companions.jpg` via geometry-preserving img2img into natural Contax T2 / Kinfolk / Monocle 35mm film editorial photography (removed plastic sheen, neon bokeh, and the musician's purple night sky/moon) while verifying sub-pixel rig alignment in `Character.tsx`.
  - Redrew all 4 wardrobe photos (`outfit_suit.jpg`, `outfit_sweater.jpg`, `outfit_shirt.jpg`, `outfit_denim.jpg`) into boutique lookbook still lifes against warm limewash plaster, travertine stone, and oak furniture.
  - Replaced code-composed app icons (`icon.png`, `favicon.png`) with a bespoke Banana3 tactile letterpress sage `N.` + terracotta dot icon on cotton-linen paper.
  - Applied an editorial film color-grading pass to `mobile/assets/careers.jpg` (softening magenta/purple stage highlights and lifting shadows for palette harmony while preserving exact 3×2 seam alignment; queued for full Banana3 sheet redraw once quota resets).
  - Updated `Character.tsx` eyelid skin tones and removed purple tints from wardrobe backdrop shades; refined navy suit collar opening.
- **Full-App Apple Button Rollout**: Delegated `GradientButton.tsx` to `AppleButton` (`capsule`, `lg`), rolled out `SegmentedControl` across `LoginScreen` (language), `JourneyScreen` (language with due badges), `GrowthPanels` (4 sections), `LifePanel` (3 letter tabs), `GrowthModal` (2 tabs), and `SubscriptionScreen` (billing cycle), and adopted Apple capsule/tinted/gray/plain/destructive buttons across `ChatScreen` (incl. iMessage-style capsule composer), `VoiceCallScreen`, `ShareCardModal`, `Collection`, `WardrobeScreen`, `CustomizationWizardScreen` (36×36 circular steppers), `Timeline`, and `Reminders`.
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.2.0` to `0.3.0`.

## [0.2.0] - 2026-12-28

### Added
- **Warm Alabaster & Sage Editorial Design System**: Unified light editorial theme (`#F8F6F2` + `#2F5246` + `#A66357`), editorial serif/sans hierarchy, high-whitespace borderless tonal surfaces, press feedback, and design specification in [`docs/design-system.md`](docs/design-system.md).
- **Bespoke Editorial Photography Assets (Banana3)**: Added 12 custom editorial photos covering Tokyo/Paris/Coast scenes, 4 studio wardrobe outfits, EN/JA/KO journey covers, linen poster/stationery base, VIP still-life banner, plus composed `icon.png` and `favicon.png`. Removed legacy `mobile/assets/dates.jpg`.
- **Career Paths, Romance Milestones & Collectible Album**: Added 6 character career paths (`backend/career.py`), opt-in relationship milestones & confession flow, collectible story card album (`backend/album.py`, `mobile/assets/careers.jpg`), and restyled `Collection.tsx` (`Shortcuts`, `CareerPanel`, `RelationshipPanel`, `AlbumPanel`, `CardDetail`).
- **Daily Schedule, Proactive Updates & 30-Day Branching Letters**: Added local schedule (`backend/activity.py`), branching 30-day letter series (`backend/letters.py`), hidden moments (`backend/life.py`), push title-only letter nudges (`backend/push.py`), welcome proactive share link in `ChatScreen.tsx`, and linen-paper `LifePanel.tsx`.
- **Multilingual Growth & Attribution v2**: Completed JA/KO interactive journeys and spaced-repetition review packs, pre-login anonymous telemetry batching (`track_public_batch`), attribution deep links (`invite_url`, `/invite/NX...` SPA rewrite), 3:4 share posters (`poster.ts`), Growth Dashboard v2, rolling 30-day guest session renewal, and `expo-secure-store` persistence.

### Changed
- Streamlined consumer UI: collapsed SMS login by default on `LoginScreen.tsx`, removed `AI 回复` bubble clutter, narrowed `GrowthModal.tsx` to 2 consumer tabs, and tucked the demo `GrowthDashboardPanel` inside Chat Settings.
- De-cluttered user-facing copy across frontend and backend (removed excessive symbols, hype exclamation marks, and dark-purple palettes).
- Fixed React Native Web `<Image>` intrinsic sizing by applying explicit `width: '100%'` and `height: '100%'` across photo surfaces and passing explicit `ratio` to `Scenery` inside album tiles and card details.
- Fixed channel conversion rate inflation in `backend/analytics.py` by deduplicating `first_source` per `anonymous_id` and `acquired_users` per `user_id`.
- Updated `scripts/package_mobile_preview.sh` to bundle all new backend modules, docs, and dynamic `mobile/assets/*` files.
- Bumped mobile app version in `mobile/package.json`, `mobile/package-lock.json`, and `mobile/app.json` from `0.1.0` to `0.2.0`.

## [0.1.0]

### Added
- Initial MVP release: companion customization wizard, bilingual chat, voice call with lip-sync/articulation, wardrobe & heart economy, English journeys, daily check-in, and SQLite persistence.
