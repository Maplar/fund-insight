import { addDays, isWeekend } from "./date";

interface YearSchedule {
  holidays: [string, string][];
  workdays: string[];
}

// 国务院办公厅 2023-2026 年部分节假日安排通知。
const SCHEDULES: Record<number, YearSchedule> = {
  2023: {
    holidays: [
      ["2023-01-01", "2023-01-02"],
      ["2023-01-21", "2023-01-27"],
      ["2023-04-05", "2023-04-05"],
      ["2023-04-29", "2023-05-03"],
      ["2023-06-22", "2023-06-24"],
      ["2023-09-29", "2023-10-06"],
    ],
    workdays: ["2023-01-28", "2023-01-29", "2023-04-23", "2023-05-06", "2023-06-25", "2023-10-07", "2023-10-08"],
  },
  2024: {
    holidays: [
      ["2024-01-01", "2024-01-01"],
      ["2024-02-10", "2024-02-17"],
      ["2024-04-04", "2024-04-06"],
      ["2024-05-01", "2024-05-05"],
      ["2024-06-10", "2024-06-10"],
      ["2024-09-15", "2024-09-17"],
      ["2024-10-01", "2024-10-07"],
    ],
    workdays: ["2024-02-04", "2024-02-18", "2024-04-07", "2024-04-28", "2024-05-11", "2024-09-14", "2024-09-29", "2024-10-12"],
  },
  2025: {
    holidays: [
      ["2025-01-01", "2025-01-01"],
      ["2025-01-28", "2025-02-04"],
      ["2025-04-04", "2025-04-06"],
      ["2025-05-01", "2025-05-05"],
      ["2025-05-31", "2025-06-02"],
      ["2025-10-01", "2025-10-08"],
    ],
    workdays: ["2025-01-26", "2025-02-08", "2025-04-27", "2025-09-28", "2025-10-11"],
  },
  2026: {
    holidays: [
      ["2026-01-01", "2026-01-03"],
      ["2026-02-15", "2026-02-23"],
      ["2026-04-04", "2026-04-06"],
      ["2026-05-01", "2026-05-05"],
      ["2026-06-19", "2026-06-21"],
      ["2026-09-25", "2026-09-27"],
      ["2026-10-01", "2026-10-07"],
    ],
    workdays: ["2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10"],
  },
};

export interface ChinaCalendar {
  years: ReadonlySet<number>;
  holidays: ReadonlySet<string>;
  workdays: ReadonlySet<string>;
}

function expandHolidays(): Set<string> {
  const dates = new Set<string>();
  for (const schedule of Object.values(SCHEDULES)) {
    for (const [start, end] of schedule.holidays) {
      for (let date = start; date <= end; date = addDays(date, 1)) dates.add(date);
    }
  }
  return dates;
}

function expandWorkdays(): Set<string> {
  return new Set(Object.values(SCHEDULES).flatMap((schedule) => schedule.workdays));
}

const years = new Set(Object.keys(SCHEDULES).map(Number));
const holidays = expandHolidays();
const workdays = expandWorkdays();

export const CHINA_CALENDAR: ChinaCalendar = { years, holidays, workdays };

export function hasYear(year: number, calendar: ChinaCalendar = CHINA_CALENDAR): boolean {
  return calendar.years.has(year);
}

export function isBusinessDay(date: string, calendar: ChinaCalendar = CHINA_CALENDAR): boolean {
  if (calendar.workdays.has(date)) return true;
  if (calendar.holidays.has(date)) return false;
  return !isWeekend(date);
}
