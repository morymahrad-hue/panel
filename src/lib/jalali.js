/**
 * Gregorian → Jalali (Persian) calendar, pure JavaScript.
 *
 * Why not `Intl.DateTimeFormat('fa-IR-u-ca-persian')`?
 *   Cloudflare Workers ship a trimmed ICU. Some calendars/locales throw
 *   `RangeError: Incomplete locale data` at runtime — a throw we would have to
 *   catch on every request. This module needs zero ICU data, works identically
 *   in Node, in the browser and on Workers, and is unit-tested against known
 *   Nowruz dates.
 *
 * Algorithm: the well-known Borkowski / jalaali-js year-break table.
 */

const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];

const div = (a, b) => Math.trunc(a / b);
const mod = (a, b) => a - Math.trunc(a / b) * b;

/** Julian Day Number of a Gregorian date (proleptic, noon-anchored). */
function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

/** Gregorian date of a Julian Day Number. */
function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j += div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

/** Leap state and the day-of-March of 1 Farvardin for a Jalali year. */
function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  if (jy < jp || jy >= BREAKS[bl - 1]) throw new RangeError(`invalid Jalali year ${jy}`);

  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  let leap = 0;
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

/**
 * Convert a Gregorian date to Jalali.
 * @param {number} gy
 * @param {number} gm 1-12
 * @param {number} gd 1-31
 * @returns {{jy:number, jm:number, jd:number}}
 */
export function toJalali(gy, gm, gd) {
  const jdn = g2d(gy, gm, gd);
  const gregorianYear = d2g(jdn).gy;
  let jy = gregorianYear - 621;
  const r = jalCal(jy);
  const firstFarvardin = g2d(gregorianYear, 3, r.march);

  let k = jdn - firstFarvardin;
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
}

/** `1405-09-10` — ISO-like, sortable, safe inside SQL/CSV. */
export function jalaliDate(gy, gm, gd) {
  const { jy, jm, jd } = toJalali(gy, gm, gd);
  return `${jy}-${String(jm).padStart(2, '0')}-${String(jd).padStart(2, '0')}`;
}

/**
 * Human Persian date from a unix timestamp (seconds).
 * `10 آذر 1405` — never throws, never depends on ICU.
 * @param {number} unixSeconds
 * @param {string} [whenEmpty] text for 0/undefined (e.g. "نامحدود")
 */
export function formatJalali(unixSeconds, whenEmpty = 'نامحدود') {
  if (!unixSeconds) return whenEmpty;
  const date = new Date(Number(unixSeconds) * 1000);
  if (Number.isNaN(date.getTime())) return whenEmpty;
  try {
    const { jm, jd, jy } = toJalali(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    return `${jd} ${JALALI_MONTHS[jm - 1]} ${jy}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Month name by 1-12 index (used by the UI when it renders dates itself). */
export function jalaliMonthName(index) {
  return JALALI_MONTHS[index - 1] || '';
}
