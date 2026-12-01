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
