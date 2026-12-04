const cache = new Map<string, Intl.NumberFormat>();

function nf(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (f === undefined) {
    f = new Intl.NumberFormat(locale, options);
    cache.set(key, f);
  }
  return f;
}

/** USD, with cents only where they still matter. */
export function money(value: number, locale: string, cents?: boolean): string {
  const showCents = cents ?? Math.abs(value) < 100;
  return nf(locale, {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: showCents ? 2 : 0,
    maximumFractionDigits: showCents ? 2 : 0,
  }).format(value);
}

/** Short money for axis ticks: $1.2K, $15K. */
export function moneyShort(value: number, locale: string): string {
  return nf(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 2 }).format(value);
}

const BILLION = 1e9;

export function compact(value: number, locale: string): string {
  // Spanish compact notation stops at millions ("8424 M"); "8,4 mil M" is how people write it.
  if (locale.startsWith('es') && Math.abs(value) >= BILLION) {
    return `${nf(locale, { maximumFractionDigits: 1 }).format(value / BILLION)} mil M`;
  }
  return nf(locale, { notation: 'compact', maximumFractionDigits: value >= 1000 ? 1 : 0 }).format(value);
}

export function integer(value: number, locale: string): string {
  return nf(locale, { maximumFractionDigits: 0 }).format(value);
}

export function percent(share: number, locale: string): string {
  return nf(locale, { style: 'percent', maximumFractionDigits: share < 0.1 ? 1 : 0 }).format(share);
}

export function multiplier(value: number, locale: string): string {
  return nf(locale, { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value);
}

const DAY_FORMAT = new Map<string, Intl.DateTimeFormat>();

function dtf(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = DAY_FORMAT.get(key);
  if (f === undefined) {
    f = new Intl.DateTimeFormat(locale, options);
    DAY_FORMAT.set(key, f);
  }
  return f;
}

/** A YYYY-MM-DD local day, read as a calendar date (no time zone shift). */
function dayDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function dayShort(day: string, locale: string): string {
  return dtf(locale, { day: 'numeric', month: 'short' }).format(dayDate(day));
}

export function dayLong(day: string, locale: string): string {
  return dtf(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(dayDate(day));
}

/** A calendar date without the weekday: "4 dic 2026", "Dec 4, 2026". */
export function dayMedium(day: string, locale: string): string {
  return dtf(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(dayDate(day));
}

export function dayRange(start: string, end: string, locale: string): string {
  return dtf(locale, { day: 'numeric', month: 'short', year: 'numeric' }).formatRange(dayDate(start), dayDate(end));
}

export function monthShort(day: string, locale: string): string {
  return dtf(locale, { month: 'short' }).format(dayDate(day));
}

export function dateTime(ms: number, locale: string): string {
  return dtf(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}

export function duration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

export function relativeTime(ms: number, now: number, locale: string): string {
  // Never "in 3 seconds": the clock ticks less often than updates land.
  const seconds = Math.min(0, Math.round((ms - now) / 1000));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (Math.abs(seconds) < 60) return rtf.format(seconds, 'second');
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, 'minute');
  return rtf.format(Math.round(minutes / 60), 'hour');
}

/** Model ids read better without the vendor prefix and date suffix. */
export function modelLabel(model: string): string {
  return model.replace(/^[a-z0-9-]+\//, '').replace(/-\d{8}$/, '');
}
