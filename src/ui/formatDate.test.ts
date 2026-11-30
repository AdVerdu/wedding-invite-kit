import { describe, expect, it } from "vitest";
import { formatEventDate } from "./formatDate";

describe("formatEventDate", () => {
  it("formats the event wall time in Spanish", () => {
    expect(formatEventDate("2027-06-12T17:00:00+02:00", "es")).toBe("12 de junio de 2027, 17:00");
  });

  it("formats the event wall time in English", () => {
    expect(formatEventDate("2027-06-12T17:00:00+02:00", "en")).toBe("12 June 2027, 17:00");
  });

  it("does not shift the date or time for other offsets", () => {
    expect(formatEventDate("2027-06-12T23:30:00-05:00", "es")).toBe("12 de junio de 2027, 23:30");
    expect(formatEventDate("2027-01-01T00:15:00+14:00", "en")).toBe("1 January 2027, 00:15");
  });

  it("supports fractional seconds and UTC", () => {
    expect(formatEventDate("2027-06-12T17:00:00.123Z", "en")).toBe("12 June 2027, 17:00");
  });

  it("returns the original value for malformed or impossible dates", () => {
    expect(formatEventDate("not-a-date", "es")).toBe("not-a-date");
    expect(formatEventDate("2027-02-30T17:00:00Z", "es")).toBe("2027-02-30T17:00:00Z");
    expect(formatEventDate("2027-06-12 17:00:00+02:00", "es")).toBe("2027-06-12 17:00:00+02:00");
  });
});
