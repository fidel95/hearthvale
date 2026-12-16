// The holidays: from 1 December to 6 January (Three Kings' Day), by the
// device's own calendar, like the seasons (seasons.ts) and the festivals
// (eventData.ts). While they're on:
// - homes and shops wear strings of colored lights along their roofs, which
//   glow after dark (HolidayLights.ts);
// - the visitor in the sky is a sleigh pulled by reindeer instead of the
//   UFO, and it leaves the same gift (SkyView.ts).
//
// Settings → Holiday lights can follow the calendar ('auto'), keep them up
// all year ('always'), or leave them off ('off'). The sleigh follows the
// same choice: no lights, no sleigh.
//
// This file is only rules: plain functions with no drawing, so the tests can
// check them in Node.

export type HolidayChoice = 'auto' | 'always' | 'off'

export const HOLIDAY_CHOICES: HolidayChoice[] = ['auto', 'always', 'off']

// Whether a value from a save or a drop-down is a real choice.
export function isHolidayChoice(value: unknown): value is HolidayChoice {
  return HOLIDAY_CHOICES.includes(value as HolidayChoice)
}

// Whether the date (a Date.now() timestamp, in the player's own time zone)
// is in the holidays. Months count from 0, so December is 11.
export function inHolidays(now: number): boolean {
  const d = new Date(now)
  const month = d.getMonth()
  return month === 11 || (month === 0 && d.getDate() <= 6)
}

// Whether the holidays are on, for this choice and date.
export function holidayOn(choice: HolidayChoice, now: number): boolean {
  if (choice === 'always') return true
  if (choice === 'off') return false
  return inHolidays(now)
}
