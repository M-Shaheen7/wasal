# Wasal (وصل) — Visual Identity

**Version:** 1.0 · 1 December 2026
**Use:** the single source of truth for the app's look. Codex implements these values as tokens in `src/theme/`.

---

## 1. Brand idea

**Name.** *Wasal* (وصل) means "arrived" and "connected" in Arabic. In Egyptian speech *"وصل؟"* is what everyone asks while waiting: *has it come yet?* The brand answers that question.

**Promise.** *Know where to stand, when it comes, and that there's a seat.*
Arabic: *اعرف تقف فين، وهييجي إمتى، وفيه مكان ولا لأ.*

**Personality.** Reliable like a timetable, warm like a neighbour, street-smart like a Cairo commuter. Never flashy, never corporate.

**Tagline options.**
- EN: *Your microbus, live.* · AR: *الميكروباص بتاعك، لايف.*
- EN: *Know before it comes.* · AR: *اعرف قبل ما ييجي.*

## 2. Logo

**Mark.** A rounded square in Wasal Teal. Inside, a white route line leaves a small circle (the rider, point A), curves once like a street, and ends in a map pin (the stop, point B). The curve echoes the Arabic letter و. The meaning: a trip that connects and arrives.

**Wordmark.** "wasal" in Cairo ExtraBold, lowercase, tight tracking (−2%). Arabic wordmark "وصل" in Cairo ExtraBold. In Arabic contexts the Arabic wordmark leads; in English, the Latin one leads, with the Arabic beside it.

**Lockups.**
- Horizontal: mark + "wasal" + thin divider + "وصل".
- App icon: mark only on teal, no text.
- Splash: mark centred on Night Navy, wordmark below in white.

**Clear space** equals the height of the pin head on every side. **Minimum size:** 24 px for the mark, 64 px wide for the lockup.

**Don't:** stretch, recolour outside the palette, add shadows or gradients, place on busy photos without the navy backing plate, or rotate.

Reference SVG (`assets/brand/wasal-mark.svg`):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="120" fill="#087F73"/>
  <circle cx="150" cy="356" r="34" fill="#FFFFFF"/>
  <path d="M150 356 C 150 250, 250 300, 300 230 S 362 160, 362 160"
        fill="none" stroke="#FFFFFF" stroke-width="30" stroke-linecap="round"/>
  <path d="M362 92 a 58 58 0 0 1 58 58 c 0 44 -58 104 -58 104 s -58 -60 -58 -104 a 58 58 0 0 1 58 -58 z"
        fill="#FFFFFF"/>
  <circle cx="362" cy="150" r="22" fill="#087F73"/>
</svg>
```

## 3. Colour

### 3.1 Core palette

| Token | Hex | Use |
| --- | --- | --- |
| `teal-600` **Wasal Teal** | `#087F73` | Primary actions, brand, selected states, own route |
| `teal-700` | `#065E55` | Pressed primary, headers on light |
| `teal-500` | `#0A9E8F` | Links, focus rings |
| `teal-50` **Mint** | `#E7F4EF` | Selected chips, soft backgrounds |
| `navy-900` **Night Navy** | `#0A2E36` | App bars, splash, dark surfaces |
| `ink-800` | `#123B3A` | Primary text on light |
| `ink-500` | `#5F716D` | Secondary text (meets 4.5:1 on white) |
| `ink-300` | `#A3B5B0` | Disabled, hairlines on dark |
| `sand-50` **Off-white** | `#F5F7F6` | App background |
| `white` | `#FFFFFF` | Cards, sheets |
| `line-200` | `#E4EBE8` | Dividers, card borders |
| `coral-500` **Pickup Coral** | `#E8805A` | Pickup pin, destination pin, request highlights |
| `coral-50` | `#FFF1E8` | Request card background |
| `sun-400` **Alert Sun** | `#F3C969` | 4-minute alert banner accent |
| `sun-50` | `#FFF8ED` | Alert banner background |

### 3.2 Semantic colours

| Token | Hex | Meaning |
| --- | --- | --- |
| `success-600` | `#27865E` | Seats free, on route, sharing active |
| `success-50` | `#E4F3EA` | Success background |
| `warning-600` | `#B7791F` | Stale GPS, few seats (1–2) |
| `warning-50` | `#FDF3E1` | Warning background |
| `danger-600` | `#D44848` | Full, SOS, errors |
| `danger-50` | `#FDE8E8` | Danger background |
| `info-600` | `#2F6FB5` | Rider's own location dot, metro |

### 3.3 Line colours (map and line chips)

Lines are told apart by colour on the map and by a code chip. Use this order; metro lines keep their official-style colours.

| Token | Hex | Typical use |
| --- | --- | --- |
| `line-1` | `#087F73` | Microbus lines (default) |
| `line-2` | `#E8805A` | Microbus lines |
| `line-3` | `#6B5BD2` | Microbus lines |
| `line-4` | `#C2410C` | Bus lines |
| `line-5` | `#0E7490` | Bus lines |
| `line-6` | `#9D174D` | Microbus lines |
| `metro-1` | `#D44848` | Metro Line 1 |
| `metro-2` | `#E3A008` | Metro Line 2 |
| `metro-3` | `#2563EB` | Metro Line 3 |

Rule: the selected line keeps its colour at full width; other lines drop to 35% opacity.

### 3.4 Dark mode (P2)
Background `#0B1F24`, surfaces `#12303A`, text `#E6F0EE`, secondary text `#9DB4AF`, primary `#2BB3A3`, coral `#F29A78`. Use a dark map style only if the tiles provider offers one.

## 4. Typography

| Role | Arabic | Latin | Weight |
| --- | --- | --- | --- |
| Display and headings | Cairo | Cairo | 700–800 |
| Body and UI | IBM Plex Sans Arabic | Inter | 400–600 |
| Numbers (ETA, seats) | Cairo | Cairo | 700, tabular figures |
| Line codes (R12, B07, M2) | Inter | Inter | 700, Latin always |

Packages: `@expo-google-fonts/cairo`, `@expo-google-fonts/ibm-plex-sans-arabic`, `@expo-google-fonts/inter`. Load before hiding the splash screen.

### Type scale (dp)

| Token | Size / line height | Use |
| --- | --- | --- |
| `display` | 32 / 40 | Big ETA number on trip screen |
| `h1` | 24 / 32 | Screen titles |
| `h2` | 20 / 28 | Section titles, card titles |
| `h3` | 17 / 24 | List titles |
| `body` | 15 / 22 | Main text |
| `body-sm` | 13 / 20 | Secondary text |
| `caption` | 12 / 16 | Labels, timestamps (minimum readable size) |
| `overline` | 11 / 16, +6% tracking, uppercase in Latin | Small section labels |

Arabic text uses the same sizes with line height +2 dp. Never use text smaller than 12 dp; the video must stay readable.

## 5. Layout, spacing, shape and depth

- **Spacing scale:** 4, 8, 12, 16, 20, 24, 32, 40. Screen side margin 16 (20 on tablets).
- **Grid:** single column on phones; cards full width.
- **Radius:** `sm` 8 (chips), `md` 12 (inputs, small cards), `lg` 16 (cards), `xl` 24 (bottom sheets), `pill` 999 (buttons, line codes).
- **Elevation:** level 0 flat with 1 px `line-200` border (default cards); level 1 `0 2 8 rgba(10,46,54,0.08)` (floating buttons on map); level 2 `0 8 24 rgba(10,46,54,0.12)` (bottom sheet). No other shadows.
- **Touch targets:** minimum 48 × 48 dp; driver primary buttons 56 dp tall.

## 6. Iconography

- Library: **Lucide** (`lucide-react-native`), stroke 2, sizes 20 / 24.
- Vehicle icons (custom, filled, 2 colours): microbus (side view, sliding door), bus (longer, two doors), metro (front view). Provide as SVG in `assets/icons/`.
- Arrows and chevrons mirror in RTL; vehicle and map icons do not.
- No emoji in the production UI.

## 7. Components

| Component | Spec |
| --- | --- |
| **Primary button** | Teal fill, white Cairo 700 16, height 52, pill radius; pressed `teal-700`; disabled `line-200` with `ink-300` text |
| **Secondary button** | White, 1.5 px teal border, teal text |
| **Danger button** | `danger-600` fill; SOS uses press-and-hold 3 s with a filling ring |
| **Line code chip** | Pill, line colour fill, white Inter 700 13, e.g. `R12`; metro chip with "M" + line number |
| **Search bar** | White card, radius 16, two rows: From (teal dot) and To (coral pin), swap button |
| **Vehicle card** | Line chip + type icon + "to Tagamoa"; big ETA range in Cairo 700 ("4–6 min"); seats row with icon and "live/estimated" tag; pickup stop + walking minutes; fare "≈ 20 EGP"; Request seat button |
| **Seat indicator** | Green when ≥ 3, warning when 1–2, danger "Full" at 0 |
| **Trip stepper** | 5 steps (Reserved, On the way, At stop, On board, Arrived); filled teal for done, ring for current, grey for next; labels 12 dp |
| **Alert banner** | `sun-50` background, `sun-400` left bar (right bar in RTL), bell icon, bold message |
| **Request card (driver)** | `coral-50` background, coral top bar, rider first name, passengers, pickup → drop-off, distance/ETA, countdown ring, Accept (primary, 56 dp) and Skip (secondary) |
| **Seat counter (driver)** | Huge number Cairo 800 48, "/ 14" in `ink-500`, − and + circular buttons 64 dp |
| **Status bar (driver)** | Green dot + "Sharing location · 3 s ago"; grey when off |
| **Bottom sheet** | Radius 24 top, handle bar, three snap points (peek 25%, half 50%, full 90%) |
| **Sponsored card** | White card, "Sponsored" overline, small image left (right in RTL), never taller than 88 dp |
| **Toast** | Navy fill, white text, bottom, 3 s |

## 8. Map style

- Base: OpenFreeMap "liberty" style; keep labels; lower POI density if possible.
- Lines: 5 px (selected 7 px with a 2 px white casing), round joins.
- Stops: 6 px circle, white fill, line-colour stroke 2 px; safe pickup points: 12 px teal circle with white shield icon.
- Vehicles: 36 dp rounded marker, white fill, line-colour border 3 px, vehicle icon inside, rotated arrow notch for heading, line code label below; "SIM" badge (navy, white text 10) top-right on simulated vehicles; "From riders" badge for crowd-sourced.
- Rider: `info-600` dot with white border and accuracy halo.
- Pickup pin: coral pin with "A"; destination: navy pin with "B".
- Walking path: 3 px dashed `ink-500`.
- Stale vehicles: 50% opacity with a clock badge.

## 9. Motion

- Durations: 150 ms (press), 250 ms (sheets, cards), 1000 ms (vehicle marker interpolation).
- Easing: standard ease-out. Respect "reduce motion": no marker interpolation, instant transitions.
- One signature moment: when a seat is reserved, the trip stepper's first dot fills and the route line between pickup and destination draws in (600 ms).
- Driver mode: no decorative animation.

## 10. Voice and tone

- Egyptian Arabic, friendly and short. Speak like a helpful neighbour, not a ministry.
- Say what happens and what to do next. Times are ranges, never false precision.
- Examples:

| Situation | Arabic | English |
| --- | --- | --- |
| Seat reserved | تم حجز كرسيك! اتجه لنقطة الركوب. | Seat reserved! Head to your pickup point. |
| 4-minute alert | الميكروباص R12 هيوصل خلال ٤ دقايق تقريباً. | Microbus R12 arrives in about 4 minutes. |
| Full | الميكروباص ده مليان. شوف اللي بعده. | This microbus is full. Check the next one. |
| No answer | السواق مردش. نطلب من الميكروباص اللي بعده؟ | The driver didn't answer. Try the next microbus? |
| Stale GPS | آخر تحديث من دقيقة — التوقيت تقريبي. | Updated a minute ago — time is approximate. |
| Driver safety | اقف في مكان آمن عشان تراجع الطلب. | Stop safely to review this request. |
| Offline | مفيش إنترنت. بنعرض آخر بيانات محفوظة. | You're offline. Showing saved data. |

## 11. Accessibility

- Contrast ≥ 4.5:1 for text (≥ 3:1 for large text and icons). Never use colour alone: seats show a number and a word.
- Every icon button has an `accessibilityLabel` in both languages.
- Support system font scaling up to 130% without clipping.
- Bright outdoor use: primary actions on solid fills, not tints.

## 12. App icon, splash and store visuals

- App icon: the mark on teal, adaptive icon for Android (foreground = white route and pin, background = teal).
- Splash: Night Navy background, centred mark, "وصل · wasal" below.
- Screenshot frames for the video: phone on Off-white background with a single teal headline.

## 13. Theme tokens (implementation)

Create `src/theme/tokens.ts` exactly with these names so all components use tokens, never raw hex:

```ts
export const colors = {
  teal600: '#087F73', teal700: '#065E55', teal500: '#0A9E8F', teal50: '#E7F4EF',
  navy900: '#0A2E36', ink800: '#123B3A', ink500: '#5F716D', ink300: '#A3B5B0',
  sand50: '#F5F7F6', white: '#FFFFFF', line200: '#E4EBE8',
  coral500: '#E8805A', coral50: '#FFF1E8', sun400: '#F3C969', sun50: '#FFF8ED',
  success600: '#27865E', success50: '#E4F3EA', warning600: '#B7791F', warning50: '#FDF3E1',
  danger600: '#D44848', danger50: '#FDE8E8', info600: '#2F6FB5',
} as const;

export const lineColors = ['#087F73', '#E8805A', '#6B5BD2', '#C2410C', '#0E7490', '#9D174D'] as const;
export const metroColors = { M1: '#D44848', M2: '#E3A008', M3: '#2563EB' } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 40 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const type = {
  display: { size: 32, line: 40 }, h1: { size: 24, line: 32 }, h2: { size: 20, line: 28 },
  h3: { size: 17, line: 24 }, body: { size: 15, line: 22 }, bodySm: { size: 13, line: 20 },
  caption: { size: 12, line: 16 }, overline: { size: 11, line: 16 },
} as const;

export const fonts = {
  displayAr: 'Cairo_800ExtraBold', displayLat: 'Cairo_800ExtraBold',
  headingAr: 'Cairo_700Bold', headingLat: 'Cairo_700Bold',
  bodyAr: 'IBMPlexSansArabic_400Regular', bodyArBold: 'IBMPlexSansArabic_600SemiBold',
  bodyLat: 'Inter_400Regular', bodyLatBold: 'Inter_600SemiBold', code: 'Inter_700Bold',
} as const;
```
