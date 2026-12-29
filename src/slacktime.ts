import type { AllMiddlewareArgs } from "@slack/bolt";

const clockPattern = /^(\d{1,2}):([0-5]\d)(?:\s*([AP]M))?$/i;
const fixedZonePattern = /^(?:GMT|UTC)(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/i;
const fullDatePattern = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/;
const partialDatePattern = /^(\d{1,2})[-/](\d{1,2})$/;
const dateTokenPattern = /^(?:today|tomorrow|yesterday|\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2})$/i;
const LOCAL_NOTE = "This is in your local timezone.";

// Fixed-offset abbreviations (US zones). Ambiguous ones like IST are intentionally excluded.
const namedOffsetsMinutes: Record<string, number> = {
    EST: -300,
    EDT: -240,
    CST: -360,
    CDT: -300,
    MST: -420,
    MDT: -360,
    PST: -480,
    PDT: -420,
};

type WallTime = {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
};

type DateOnly = {
    year: number;
    month: number;
    day: number;
};

type Clock = {
    hour: number;
    minute: number;
    meridiem?: string;
};

function wallTimeEpoch(value: WallTime): number {
    const date = new Date(0);
    date.setUTCFullYear(value.year, value.month - 1, value.day);
    date.setUTCHours(value.hour, value.minute, 0, 0);
    return date.getTime();
}

function dateParts(epoch: number, timeZone: string): WallTime {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(epoch);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return {
        year: Number(values.year),
        month: Number(values.month),
        day: Number(values.day),
        hour: Number(values.hour),
        minute: Number(values.minute),
    };
}

function sameWallTime(left: WallTime, right: WallTime): boolean {
    return left.year === right.year && left.month === right.month && left.day === right.day &&
        left.hour === right.hour && left.minute === right.minute;
}

function parseFixedOffset(zone: string): number | undefined {
    const named = namedOffsetsMinutes[zone.toUpperCase()];
    if (named !== undefined) return named;
    const match = fixedZonePattern.exec(zone);
    if (!match) return undefined;
    if (!match[1]) return 0;
    const hours = Number(match[2]);
    const minutes = match[3] ? Number(match[3]) : 0;
    if (hours > 23 || minutes > 59) throw new Error("Invalid timezone offset.");
    const offset = hours * 60 + minutes;
    return match[1] === "+" ? offset : -offset;
}

function looksLikeZone(token: string): boolean {
    if (/^(?:GMT|UTC)(?:[+-]|$)/i.test(token)) return true;
    if (namedOffsetsMinutes[token.toUpperCase()] !== undefined) return true;
    return /^[A-Za-z_][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+$/.test(token);
}

function toEpoch(value: WallTime, zone: string): number {
    const fixedOffset = parseFixedOffset(zone);
    if (fixedOffset !== undefined) return wallTimeEpoch(value) - fixedOffset * 60_000;

    const wallEpoch = wallTimeEpoch(value);
    const offsets = new Set<number>();
    for (let hours = -36; hours <= 36; hours += 6) {
        const sample = wallEpoch + hours * 3_600_000;
        const local = dateParts(sample, zone);
        offsets.add(wallTimeEpoch(local) - sample);
    }

    const candidates = [...offsets]
        .map(offset => wallEpoch - offset)
        .filter(candidate => sameWallTime(dateParts(candidate, zone), value))
        .sort((a, b) => a - b);
    if (candidates.length === 0) throw new Error("That local time does not exist in this timezone.");
    return candidates[0]!;
}

function todayInZone(zone: string, nowMs: number): DateOnly {
    const fixedOffset = parseFixedOffset(zone);
    if (fixedOffset !== undefined) {
        const shifted = new Date(nowMs + fixedOffset * 60_000);
        return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
    }
    const local = dateParts(nowMs, zone);
    return { year: local.year, month: local.month, day: local.day };
}

function addDays(date: DateOnly, days: number): DateOnly {
    const shifted = new Date(wallTimeEpoch({ ...date, hour: 0, minute: 0 }) + days * 86_400_000);
    return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

function validateDate(year: number, month: number, day: number): DateOnly {
    if (year < 1 || month < 1 || month > 12 || day < 1) {
        throw new Error("The date or time is out of range.");
    }
    const date = new Date(wallTimeEpoch({ year, month, day, hour: 0, minute: 0 }));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
        throw new Error("That calendar date does not exist.");
    }
    return { year, month, day };
}

function resolveDate(token: string | undefined, today: DateOnly): DateOnly {
    if (!token) return today;
    const lower = token.toLowerCase();
    if (lower === "today") return today;
    if (lower === "tomorrow") return addDays(today, 1);
    if (lower === "yesterday") return addDays(today, -1);

    const full = fullDatePattern.exec(token);
    if (full) return validateDate(Number(full[1]), Number(full[2]), Number(full[3]));

    const partial = partialDatePattern.exec(token);
    if (partial) {
        const month = Number(partial[1]);
        const day = Number(partial[2]);
        const year = (month * 100 + day) < (today.month * 100 + today.day) ? today.year + 1 : today.year;
        return validateDate(year, month, day);
    }
    throw new Error("Use a date like `2026-12-29`, `12-29`, `today`, or `tomorrow`.");
}

function parseClock(raw: string): Clock {
    const match = clockPattern.exec(raw.trim());
    if (!match) throw new Error("Use a valid time and timezone, like 13:00 UTC or 1:00 PM America/New_York.");
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    const meridiem = match[3]?.toUpperCase();
    if (meridiem) {
        if (hour < 1 || hour > 12) throw new Error("The date or time is out of range.");
        return { hour, minute, meridiem };
    }
    if (hour > 23) throw new Error("The date or time is out of range.");
    return { hour, minute };
}

function clockTo24(hour: number, meridiem?: string): number {
    return meridiem ? hour % 12 + (meridiem === "PM" ? 12 : 0) : hour;
}

function formatDateTag(epochSeconds: number, date: DateOnly, clock: Clock, zone: string): string {
    const monthName = new Intl.DateTimeFormat("en-US", {
        month: "long",
        timeZone: "UTC",
    }).format(new Date(wallTimeEpoch({ ...date, hour: 0, minute: 0 })));
    const hour24 = clockTo24(clock.hour, clock.meridiem);
    const time = `${hour24 % 12 || 12}:${String(clock.minute).padStart(2, "0")} ${hour24 < 12 ? "AM" : "PM"}`;
    const fallback = `${monthName} ${date.day}, ${date.year} at ${time} ${zone}`;
    return `<!date^${epochSeconds}^{date_short_pretty} at {time}|${fallback}>`;
}

export function slackTime(input: string, defaultTimeZone?: string, now: Date = new Date()): { timestamp: number; text: string } {
    const tokens = input.trim().split(/\s+/).filter(Boolean);
    const last = tokens[tokens.length - 1];
    let zone = defaultTimeZone;
    if (last && looksLikeZone(last)) {
        zone = tokens.pop()!;
    }
    if (!zone) {
        throw new Error("Include a timezone like EST or GMT+5:30 (or enable the users:read scope so the bot can use your Slack timezone).");
    }

    try {
        const dateIndices = tokens.flatMap((token, index) => dateTokenPattern.test(token) ? [index] : []);
        if (dateIndices.length > 1) {
            throw new Error("Use only one date (like today, tomorrow, or 2026-12-29).");
        }
        let dateToken: string | undefined;
        if (dateIndices.length === 1) {
            dateToken = tokens.splice(dateIndices[0]!, 1)[0];
        }

        const timePart = tokens.join(" ").trim();
        if (!timePart) {
            throw new Error("Include a time, like `/slacktime 3:30 PM` or `/slacktime tomorrow 2:00 PM - 4:30 PM EST`.");
        }

        const today = todayInZone(zone, now.getTime());
        const date = resolveDate(dateToken, today);

        const timeParts = timePart.split(/\s*(?:[-–—])\s*|\s+to\s+/i);
        if (timeParts.length > 2) {
            throw new Error("Use a single time or a start and end time range.");
        }

        const startClock = parseClock(timeParts[0]!);
        const startEpoch = Math.floor(toEpoch({
            ...date,
            hour: clockTo24(startClock.hour, startClock.meridiem),
            minute: startClock.minute,
        }, zone) / 1000);

        if (timeParts.length === 1) {
            return {
                timestamp: startEpoch,
                text: `${formatDateTag(startEpoch, date, startClock, zone)}\n${LOCAL_NOTE}`,
            };
        }

        const endClock = parseClock(timeParts[1]!);
        let endHour24 = clockTo24(endClock.hour, endClock.meridiem);
        let endEpoch: number;
        if (!endClock.meridiem && startClock.meridiem) {
            const otherMeridiem = startClock.meridiem === "AM" ? "PM" : "AM";
            const candidates = [startClock.meridiem, otherMeridiem]
                .map(meridiem => {
                    const hour = clockTo24(endClock.hour, meridiem);
                    return { hour, epoch: Math.floor(toEpoch({ ...date, hour, minute: endClock.minute }, zone) / 1000) };
                })
                .filter(candidate => candidate.epoch > startEpoch)
                .sort((a, b) => a.epoch - b.epoch);
            if (candidates.length === 0) {
                throw new Error("End time must be after the start time.");
            }
            endHour24 = candidates[0]!.hour;
            endEpoch = candidates[0]!.epoch;
        } else {
            endEpoch = Math.floor(toEpoch({ ...date, hour: endHour24, minute: endClock.minute }, zone) / 1000);
        }

        if (endEpoch <= startEpoch) {
            throw new Error("End time must be after the start time.");
        }

        const startTag = formatDateTag(startEpoch, date, startClock, zone);
        const endTag = formatDateTag(endEpoch, date, { hour: endHour24, minute: endClock.minute }, zone);
        return {
            timestamp: startEpoch,
            text: `${startTag} - ${endTag}\n${LOCAL_NOTE}`,
        };
    } catch (error) {
        if (error instanceof RangeError) throw new Error("That timezone is not recognized.");
        throw error;
    }
}

// Slack does not deliver custom slash commands from inside threads. Mentioning the bot with
// `@Jqbot slacktime ...` (or `@Jqbot /slacktime ...`) is the thread-safe alternative.
export function slackTimeMentionInput(text: string, botUserId: string | undefined): string | undefined {
    if (!botUserId) return undefined;
    const withoutBotMention = text.split(`<@${botUserId}>`).join(" ").trim();
    const match = /^\/?slacktime(?:\s+([\s\S]*))?$/i.exec(withoutBotMention);
    return match ? (match[1] ?? "").trim() : undefined;
}

export async function runSlackTime({ client, text, userId, channelId, threadTs }: {
    client: AllMiddlewareArgs["client"];
    text: string;
    userId: string;
    channelId: string;
    threadTs?: string | undefined;
}) {
    const thread = threadTs ? { thread_ts: threadTs } : {};

    let userTimeZone: string | undefined;
    try {
        const info = await client.users.info({ user: userId });
        userTimeZone = info.user?.tz;
    } catch {
        userTimeZone = undefined;
    }

    let result: ReturnType<typeof slackTime>;
    try {
        result = slackTime(text, userTimeZone);
    } catch (error) {
        const detail = error instanceof Error ? error.message : "Invalid date, time, or timezone.";
        await client.chat.postEphemeral({
            channel: channelId,
            user: userId,
            ...thread,
            text: `${detail}\nExamples: \`3:30 PM EST\`, \`tomorrow 2:00 PM - 4:30 PM GMT+5:30\`, \`15:00 America/New_York\` — prefix with \`/slacktime\` in a channel or \`@Jqbot slacktime\` in a thread.`,
        });
        return;
    }

    await client.chat.postMessage({
        channel: channelId,
        ...thread,
        text: result.text,
        mrkdwn: true,
    });
}
