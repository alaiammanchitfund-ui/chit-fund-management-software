import type { FixedSeriesCode } from './types';

export const FIXED_CAPACITY = 20;
export const MIN_VISIBLE_GROUPS = 20;

export function unusedGroupName(series: FixedSeriesCode, names: string[]) {
  const used = new Set(names);
  let n = 1;
  while (used.has(series + n)) n++;
  return series + n;
}

// All initial slots are available immediately. Extend the list as more are created.
export function fixedGroupSlots(series: FixedSeriesCode, names: string[]) {
  const used = new Set(names);
  const count = Math.max(MIN_VISIBLE_GROUPS, ...names.filter(name => name.startsWith(series))
    .map(name => Number(name.slice(1)) || 0));
  const slots = Array.from({ length: count }, (_, i) => series + (i + 1));
  if (slots.every(name => used.has(name))) slots.push(series + (count + 1));
  return slots;
}
