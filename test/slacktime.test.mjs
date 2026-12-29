import { test } from "node:test";
import assert from "node:assert/strict";
import { slackTime } from "../src/slacktime.ts";

// Fixed "now": 2026-12-29 18:00 UTC (1:00 PM EST in New York)
const NOW = new Date("2026-12-29T18:00:00.000Z");
const epoch = (y, m, d, h, min) => Date.UTC(y, m - 1, d, h, min) / 1000;

test("converts a GMT fixed offset to Unix seconds and Slack date syntax with local timezone note", () => {
    assert.deepEqual(slackTime("2026-12-29 13:00 GMT+05:30", undefined, NOW), {
        timestamp: 1798529400,
        text: "<!date^1798529400^{date_short_pretty} at {time}|December 29, 2026 at 1:00 PM GMT+05:30>\nThis is in your local timezone.",
    });
});

test("supports UTC, separated 12-hour input, and IANA timezones", () => {
    assert.equal(slackTime("2026-12-29 1:00 PM UTC", undefined, NOW).timestamp, 1798549200);
    assert.equal(slackTime("2026-12-29 1:00 PM America/New_York", undefined, NOW).timestamp, 1798567200);
});

test("supports EST and GMT+5:30 shorthand and compact am/pm input", () => {
    const fromEst = slackTime("2026-12-29 3:30 AM EST", undefined, NOW);
    assert.equal(fromEst.timestamp, 1798533000);
    assert.equal(fromEst.text, "<!date^1798533000^{date_short_pretty} at {time}|December 29, 2026 at 3:30 AM EST>\nThis is in your local timezone.");
    assert.equal(slackTime("2026-12-29 2:00pm GMT+5:30", undefined, NOW).timestamp, fromEst.timestamp);
});

test("defaults to today when only a time is given", () => {
    // 3:30 PM EST on Dec 29 = 20:30 UTC
    const result = slackTime("3:30 PM EST", undefined, NOW);
    assert.equal(result.timestamp, epoch(2026, 12, 29, 20, 30));

    // Bare 3:30 = 03:30 (24-hour clock)
    assert.equal(slackTime("3:30 UTC", undefined, NOW).timestamp, epoch(2026, 12, 29, 3, 30));

    // Uses defaultTimeZone when timezone omitted, including local date (not UTC date)
    // In Los Angeles (UTC-8) at 18:00 UTC it is still Dec 29 10:00 AM; at 07:00 UTC it is Dec 28 11:00 PM
    const earlyUtc = new Date("2026-12-29T07:00:00.000Z");
    assert.equal(slackTime("3:30 PM", "America/Los_Angeles", earlyUtc).timestamp, epoch(2026, 12, 28, 23, 30));

    // And with a fixed-offset default zone crossing midnight in the other direction
    assert.equal(slackTime("3:30 PM", "Asia/Kolkata", earlyUtc).timestamp, epoch(2026, 12, 29, 10, 0));
});

test("accepts today, tomorrow, and yesterday before or after the time", () => {
    const tomorrowBefore = slackTime("tomorrow 3:30 PM EST", undefined, NOW);
    const tomorrowAfter = slackTime("3:30 PM tomorrow EST", undefined, NOW);
    assert.equal(tomorrowBefore.timestamp, epoch(2026, 12, 30, 20, 30));
    assert.equal(tomorrowAfter.timestamp, tomorrowBefore.timestamp);

    assert.equal(slackTime("today 3:30 PM EST", undefined, NOW).timestamp, epoch(2026, 12, 29, 20, 30));
    assert.equal(slackTime("Yesterday 09:00 UTC", undefined, NOW).timestamp, epoch(2026, 12, 28, 9, 0));

    // tomorrow using default timezone (user's profile tz)
    assert.equal(slackTime("tomorrow 3:30 PM", "America/New_York", NOW).timestamp, epoch(2026, 12, 30, 20, 30));
});

test("treats the year as optional in YYYY-MM-DD / MM-DD / MM/DD dates", () => {
    assert.equal(slackTime("12-30 3:30 PM EST", undefined, NOW).timestamp, epoch(2026, 12, 30, 20, 30));
    assert.equal(slackTime("12/30 15:30 UTC", undefined, NOW).timestamp, epoch(2026, 12, 30, 15, 30));
    assert.equal(slackTime("2026/12/30 15:30 UTC", undefined, NOW).timestamp, epoch(2026, 12, 30, 15, 30));
    assert.equal(slackTime("3:30 PM 12-30 EST", undefined, NOW).timestamp, epoch(2026, 12, 30, 20, 30));

    // Year omitted: rolls to next year if that month/day has already passed this year
    const newYearsEve = new Date("2026-12-31T17:00:00.000Z"); // noon EST Dec 31
    assert.equal(slackTime("1-5 3:00 PM", "EST", newYearsEve).timestamp, epoch(2027, 1, 5, 20, 0));
    assert.equal(slackTime("12-31 3:00 PM", "EST", newYearsEve).timestamp, epoch(2026, 12, 31, 20, 0));
});

test("formats time ranges with both endpoints localized and the note", () => {
    const range = slackTime("2026-12-29 2:00 PM - 4:30 PM GMT+5:30", undefined, NOW);
    assert.equal(range.timestamp, 1798533000);
    assert.equal(range.text,
        "<!date^1798533000^{date_short_pretty} at {time}|December 29, 2026 at 2:00 PM GMT+5:30> - " +
        "<!date^1798542000^{date_short_pretty} at {time}|December 29, 2026 at 4:30 PM GMT+5:30>\nThis is in your local timezone.");

    const estRange = slackTime("3:30 AM - 6:00 AM EST", undefined, NOW);
    assert.ok(estRange.text.includes("<!date^1798533000^"));
    assert.ok(estRange.text.includes("<!date^1798542000^"));

    // End time can omit AM/PM when start has one, and "to" or tomorrow work
    const inferredEnd = slackTime("tomorrow 2:00 PM - 4:30 GMT+5:30", undefined, NOW);
    assert.ok(inferredEnd.text.includes("<!date^1798619400^")); // Dec 30 14:00 IST = 08:30 UTC
    assert.equal(slackTime("2:00 PM to 4:30 PM GMT+5:30", undefined, NOW).timestamp,
        slackTime("2026-12-29 2:00 PM - 4:30 PM GMT+5:30", undefined, NOW).timestamp);
});

test("rejects missing timezone when no default is available", () => {
    assert.throws(() => slackTime("3:30 PM", undefined, NOW), { message: /timezone/i });
    // Explicit timezone works without a default
    assert.equal(slackTime("3:30 PM EST", undefined, NOW).timestamp, epoch(2026, 12, 29, 20, 30));
});

test("rejects malformed, impossible, and nonexistent local date/time input", () => {
    for (const input of [
        "2026-02-29 13:00 UTC",
        "02-29 13:00 UTC",
        "2026-12-29 25:00 UTC",
        "2026-12-29 13:00 Not/AZone",
        "2026-03-08 02:30 America/New_York",
        "2026-12-29 13:00 GMT+99:00",
    ]) {
        assert.throws(() => slackTime(input, undefined, NOW), { message: /date|time|timezone|offset/i });
    }
});

test("rejects ranges whose end is not after their start or duplicate dates", () => {
    assert.throws(() => slackTime("4:30 PM - 2:00 PM GMT+5:30", undefined, NOW), { message: /End time must be after/i });
    assert.throws(() => slackTime("13:00 - 13:00 UTC", undefined, NOW), { message: /End time must be after/i });
    assert.throws(() => slackTime("today tomorrow 3:30 PM EST", undefined, NOW), { message: /one date/i });
});
