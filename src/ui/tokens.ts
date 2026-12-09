/** Chrono design tokens: true black, cool greys, one light blue accent. */
export const C = {
  ink: '#000000',
  s1: '#0E0F10',
  s2: '#16181A',
  s3: '#212327',
  nav: '#1B1D20',
  line: '#2A2D31',
  fg: '#EEF2F6',
  muted: '#99A2AC',
  faint: '#69717A',
  accent: '#8CC8FF',
  accentInk: '#032340',
  accentSoft: '#10283D',
  danger: '#FF8A80',
  scrim: 'rgba(0,0,0,0.55)',
} as const;

export const R = { sm: 12, md: 16, lg: 28, pill: 999 } as const;

export const T = {
  display: { fontSize: 40, fontWeight: '900' as const, letterSpacing: -1.2, color: C.fg },
  title: { fontSize: 17, fontWeight: '600' as const, color: C.fg },
  body: { fontSize: 15, fontWeight: '500' as const, color: C.fg },
  meta: { fontSize: 12, color: C.muted, fontFamily: 'monospace' },
  label: { fontSize: 13, fontWeight: '500' as const, color: C.muted },
} as const;
