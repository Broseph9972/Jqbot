import { test } from "node:test";
import assert from "node:assert/strict";
import { slackTime } from "../src/slacktime.ts";

test("converts a GMT fixed offset to Unix seconds and Slack date syntax with local timezone note", () => {
    assert.deepEqual(slackTime("2026-12-29 13:00 GMT+05:30"), {
        timestamp: 1798529400,
        text: "<!date^1798529400^{date_short_pretty} at {time}|December 29, 2026 at 1:00 PM GMT+05:30> This is in your local timezone.",
    });
});

test("supports UTC, separated 12-hour input, and IANA timezones", () => {
    assert.equal(slackTime("2026-12-29 1:00 PM UTC").timestamp, 1798549200);
    assert.equal(slackTime("2026-12-29 1:00 PM America/New_York").timestamp, 1798567200);
});

test("supports EST and GMT+5:30 shorthand and compact am/pm input", () => {
    const fromEst = slackTime("2026-12-29 3:30 AM EST");
    assert.equal(fromEst.timestamp, 1798533000);
    assert.equal(fromEst.text, "<!date^1798533000^{date_short_pretty} at {time}|December 29, 2026 at 3:30 AM EST> This is in your local timezone.");

    assert.equal(slackTime("2026-12-29 2:00pm GMT+5:30").timestamp, fromEst.timestamp);
});

test("formats time ranges with both endpoints localized and the note", () => {
    const range = slackTime("2026-12-29 2:00 PM - 4:30 PM GMT+5:30");
    assert.equal(range.timestamp, 1798533000);
    assert.equal(range.text,
        "<!date^1798533000^{date_short_pretty} at {time}|December 29, 2026 at 2:00 PM GMT+5:30> - " +
        "<!date^1798542000^{date_short_pretty} at {time}|December 29, 2026 at 4:30 PM GMT+5:30> This is in your local timezone.");

    // Equivalent range written in EST produces the exact same two timestamps
    const estRange = slackTime("2026-12-29 3:30 AM - 6:00 AM EST");
    assert.ok(estRange.text.includes("<!date^1798533000^"));
    assert.ok(estRange.text.includes("<!date^1798542000^"));

    // End time can omit AM/PM when start has one
    const inferredEnd = slackTime("2026-12-29 2:00 PM - 4:30 GMT+5:30");
    assert.equal(inferredEnd.text, range.text);

    // "to" separator works too
    assert.equal(slackTime("2026-12-29 2:00 PM to 4:30 PM GMT+5:30").text, range.text);
});

test("rejects malformed, impossible, and nonexistent local date/time input", () => {
    for (const input of [
        "2026-02-29 13:00 UTC",
        "2026-12-29 25:00 UTC",
        "2026-12-29 13:00 Not/AZone",
        "2026-03-08 02:30 America/New_York",
        "2026-12-29 13:00 GMT+99:00",
    ]) {
        assert.throws(() => slackTime(input), { message: /date|time|timezone|offset/i });
    }
});

test("rejects ranges whose end is not after their start", () => {
    assert.throws(() => slackTime("2026-12-29 4:30 PM - 2:00 PM GMT+5:30"), { message: /End time must be after/i });
    assert.throws(() => slackTime("2026-12-29 13:00 - 13:00 UTC"), { message: /End time must be after/i });
});
