import type { SupportedLanguage } from "../content/types";

const WALL_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

const LOCALES = {
  es: "es-ES",
  en: "en-GB",
} as const satisfies Record<SupportedLanguage, string>;

const NUMBER = /^\d+$/;

const readPart = (value: string | undefined): number | null => {
  if (!value || !NUMBER.test(value)) {
    return null;
  }
  return Number(value);
};

export function formatEventDate(isoDate: string, language: SupportedLanguage): string {
  const match = WALL_TIME_PATTERN.exec(isoDate);
  if (!match) {
    return isoDate;
  }

  const year = readPart(match[1]);
  const month = readPart(match[2]);
  const day = readPart(match[3]);
  const hour = readPart(match[4]);
  const minute = readPart(match[5]);

  if (year === null || month === null || day === null || hour === null || minute === null) {
    return isoDate;
  }

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getUTCHours() !== hour ||
    date.getUTCMinutes() !== minute
  ) {
    return isoDate;
  }

  const locale = LOCALES[language];
  const datePart = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
  const timePart = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(date);

  return `${datePart}, ${timePart}`;
}
