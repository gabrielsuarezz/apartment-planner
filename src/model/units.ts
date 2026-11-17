/* Length formatting. Plan lengths are feet; furniture lengths are inches. */

/** 12.5 -> 12' 6" */
export function fmt(ft: number): string {
  let inch = Math.round(ft * 12);
  const f = Math.floor(inch / 12);
  inch -= f * 12;
  return `${f}' ${inch}"`;
}

/** 12.5 -> 12'6" */
export function fmtShort(ft: number): string {
  const inch = Math.round(ft * 12);
  const f = Math.floor(inch / 12);
  return `${f}'${inch - f * 12}"`;
}

/** 65.25 -> 65.25" (at most two decimals, trailing zeros dropped) */
export function inches(v: number): string {
  return `${+v.toFixed(2)}"`;
}

/** 65.25 -> 65" */
export function inchesRound(v: number): string {
  return `${Math.round(v)}"`;
}

export const uid = (): string => Math.random().toString(36).slice(2, 9);
