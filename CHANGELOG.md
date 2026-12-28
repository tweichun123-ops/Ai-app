# Changelog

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
