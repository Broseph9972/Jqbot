import { test } from "node:test";
import assert from "node:assert/strict";
import { slackTime } from "../src/slacktime.ts";

test("converts a GMT fixed offset to Unix seconds and Slack date syntax", () => {
    assert.deepEqual(slackTime("2026-12-29 13:00 GMT+05:30"), {
        timestamp: 1798529400,
        text: "<!date^1798529400^{date_short_pretty} at {time}|December 29, 2026 at 1:00 PM GMT+05:30>",
    });
});

test("supports UTC, separated 12-hour input, and IANA timezones", () => {
    assert.equal(slackTime("2026-12-29 1:00 PM UTC").timestamp, 1798549200);
    assert.equal(slackTime("2026-12-29 1:00 PM America/New_York").timestamp, 1798567200);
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
