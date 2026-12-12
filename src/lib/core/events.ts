import { addDays, spDay, spMidnightIso, weekday } from './dates';

const pad = (n: number) => String(n).padStart(2, '0');
const day = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** n-ésimo `dow` (0=dom) do mês. */
export function nthWeekday(y: number, m: number, dow: number, n: number): string {
  const first = weekday(day(y, m, 1));
  return day(y, m, 1 + ((dow - first + 7) % 7) + (n - 1) * 7);
}

/** Calendário do varejo BR de um ano, em ordem. */
export function retailCalendar(y: number): { name: string; day: string }[] {
  return [
    { name: 'Dia do Consumidor', day: day(y, 3, 15) },
    { name: 'Dia das Mães', day: nthWeekday(y, 5, 0, 2) },
    { name: 'Prime Day', day: day(y, 7, 15) }, // data oficial varia; aproximação
    { name: '9.9', day: day(y, 9, 9) },
    { name: '10.10', day: day(y, 10, 10) },
    { name: '11.11', day: day(y, 11, 11) },
    { name: 'Black Friday', day: addDays(nthWeekday(y, 11, 4, 4), 1) }, // sexta após a 4ª quinta (Thanksgiving dos EUA)
    { name: '12.12', day: day(y, 12, 12) },
    { name: 'Natal', day: day(y, 12, 25) },
  ].sort((a, b) => a.day.localeCompare(b.day));
}

/** Próximo evento; no próprio dia do evento ele ainda é o "próximo" (está acontecendo). */
export function nextRetailEvent(now: Date): { name: string; startsAt: string } | null {
  const y = Number(spDay(now).slice(0, 4));
  for (const e of [...retailCalendar(y), ...retailCalendar(y + 1)]) {
    const startsAt = spMidnightIso(e.day);
    if (Date.parse(startsAt) + 86_400_000 > now.getTime()) return { name: e.name, startsAt };
  }
  return null;
}
