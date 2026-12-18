import { useSyncExternalStore } from 'react';
import tamil from './tamil.json';

const key = 'chitflow.language';
let language = 'en';
try { if (localStorage.getItem(key) === 'ta') language = 'ta'; } catch { /* Private storage unavailable */ }
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => language);
}
export const isTamil = () => language === 'ta';
export function changeLanguage(value: string) {
  language = value === 'ta' ? 'ta' : 'en';
  document.documentElement.lang = language;
  try { localStorage.setItem(key, language); } catch { /* Session only */ }
  listeners.forEach(listener => listener());
}
if (typeof document !== 'undefined') document.documentElement.lang = language;
const words = new Map(Object.entries(tamil).map(([k,v]) => [k.toLowerCase(), v]));
export function t(text: string) {
  if (!isTamil() || !text) return text;
  const normalized = text.trim().replaceAll('_', ' ').toLowerCase();
  return words.get(normalized) ?? text;
}
