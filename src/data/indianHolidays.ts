export interface IndianHoliday {
  date: string; // YYYY-MM-DD
  name: string;
}

export const INDIAN_PUBLIC_HOLIDAYS: IndianHoliday[] = [
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-03-04', name: 'Holi' },
  { date: '2026-08-15', name: 'Independence Day' },
  { date: '2026-08-28', name: 'Raksha Bandhan' },
  { date: '2026-10-02', name: 'Gandhi Jayanti' },
  { date: '2026-10-20', name: 'Dussehra' },
  { date: '2026-11-08', name: 'Diwali' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-01-14', name: 'Makar Sankranti' },
  { date: '2027-01-26', name: 'Republic Day' },
  { date: '2027-03-22', name: 'Holi' },
  { date: '2027-08-15', name: 'Independence Day' },
  { date: '2027-10-02', name: 'Gandhi Jayanti' },
  { date: '2027-10-29', name: 'Diwali' },
  { date: '2027-12-25', name: 'Christmas Day' },
];

export function getTodayIndianHoliday(todayIso?: string): string | null {
  const iso = todayIso ?? new Date().toISOString().slice(0, 10);
  const found = INDIAN_PUBLIC_HOLIDAYS.find((h) => h.date === iso);
  return found ? found.name : null;
}
