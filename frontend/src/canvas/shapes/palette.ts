export interface AccentTokens {
  stroke: string;
  badge: string;
  bg: string;
  border: string;
  textHex: string;
  tldrawColor:
    | 'black'
    | 'blue'
    | 'violet'
    | 'green'
    | 'orange'
    | 'red'
    | 'light-blue'
    | 'grey'
    | 'yellow';
}

export const ACCENT_MAP: Record<string, AccentTokens> = {
  black: {
    stroke: '#0F172A',
    badge: '#0F172A',
    bg: 'rgba(15, 23, 42, 0.06)',
    border: 'rgba(15, 23, 42, 0.18)',
    textHex: '#0F172A',
    tldrawColor: 'black',
  },
  indigo: {
    stroke: '#4F46E5',
    badge: '#4338CA',
    bg: 'rgba(79, 70, 229, 0.08)',
    border: 'rgba(79, 70, 229, 0.28)',
    textHex: '#3730A3',
    tldrawColor: 'violet',
  },
  violet: {
    stroke: '#7C3AED',
    badge: '#6D28D9',
    bg: 'rgba(124, 58, 237, 0.08)',
    border: 'rgba(124, 58, 237, 0.28)',
    textHex: '#5B21B6',
    tldrawColor: 'violet',
  },
  blue: {
    stroke: '#2563EB',
    badge: '#1D4ED8',
    bg: 'rgba(37, 99, 235, 0.08)',
    border: 'rgba(37, 99, 235, 0.28)',
    textHex: '#1E40AF',
    tldrawColor: 'blue',
  },
  emerald: {
    stroke: '#059669',
    badge: '#047857',
    bg: 'rgba(5, 150, 105, 0.09)',
    border: 'rgba(5, 150, 105, 0.30)',
    textHex: '#065F46',
    tldrawColor: 'green',
  },
  amber: {
    stroke: '#D97706',
    badge: '#B45309',
    bg: 'rgba(217, 119, 6, 0.09)',
    border: 'rgba(217, 119, 6, 0.30)',
    textHex: '#92400E',
    tldrawColor: 'orange',
  },
  rose: {
    stroke: '#E11D48',
    badge: '#BE123C',
    bg: 'rgba(225, 29, 72, 0.08)',
    border: 'rgba(225, 29, 72, 0.28)',
    textHex: '#9F1239',
    tldrawColor: 'red',
  },
  cyan: {
    stroke: '#0891B2',
    badge: '#0E7490',
    bg: 'rgba(8, 145, 178, 0.08)',
    border: 'rgba(8, 145, 178, 0.28)',
    textHex: '#155E75',
    tldrawColor: 'light-blue',
  },
  slate: {
    stroke: '#475569',
    badge: '#334155',
    bg: 'rgba(71, 85, 105, 0.07)',
    border: 'rgba(71, 85, 105, 0.22)',
    textHex: '#1E293B',
    tldrawColor: 'grey',
  },
};

export const RTL_REGEX = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿֐-׿]/;

export function isRtlText(text: string): boolean {
  return RTL_REGEX.test(text);
}
