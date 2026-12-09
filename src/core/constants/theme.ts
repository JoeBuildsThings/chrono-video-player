export const THEME = {
  colors: {
    bgAbyss: '#000000',
    bgDeepCobalt: '#0E0F10',
    bgElevated: '#16181A',
    glassSurface: '#16181A',
    glassSurfaceHeavy: '#16181A',
    glassSurfaceLight: '#212327',
    glassHud: 'rgba(0, 0, 0, 0.72)',
    borderSpecular: '#2A2D31',
    borderSubtle: '#2A2D31',
    borderActive: '#8CC8FF',
    accentElectric: '#8CC8FF',
    accentCyan: '#8CC8FF',
    accentCobalt: '#8CC8FF',
    accentGlow: 'rgba(140, 200, 255, 0.16)',
    textPrimary: '#EEF2F6',
    textSecondary: '#99A2AC',
    textMuted: '#69717A',
    statusSuccess: '#7EE0A8',
    statusWarning: '#FFD27A',
    statusDanger: '#FF8A80',
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
  radius: {
    sm: 12,
    md: 16,
    lg: 20,
    xl: 28,
    pill: 999,
  },
  typography: {
    monoFamily: 'monospace',
  },
} as const;

export const EQ_PRESETS = [
  { id: 'flat', name: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'cinema', name: 'VLC Cinema', bands: [4, 3, 2, 0, -1, 1, 3, 4, 3, 2] },
  { id: 'bass', name: 'Bass Boost', bands: [7, 6, 4, 2, 0, 0, 1, 1, 2, 2] },
  { id: 'vocal', name: 'Clear Dialogue', bands: [-3, -2, 0, 3, 5, 5, 3, 1, 0, -1] },
  { id: 'night', name: 'Night', bands: [-3, -2, 0, 2, 3, 2, 1, 0, -1, -2] },
] as const;

export const EQ_FREQUENCIES = ['60Hz', '170Hz', '310Hz', '600Hz', '1kHz', '3kHz', '6kHz', '12kHz', '14kHz', '16kHz'] as const;
