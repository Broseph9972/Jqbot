const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;
const timePattern = /^(\d{1,2}):([0-5]\d)$/;
const fixedZonePattern = /^(?:GMT|UTC)(?:([+-])(\d{2}):(\d{2}))?$/i;

type WallTime = {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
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
    const match = fixedZonePattern.exec(zone);
    if (!match) return undefined;
    if (!match[1]) return 0;
    const hours = Number(match[2]);
    const minutes = Number(match[3]);
    if (hours > 23 || minutes > 59) throw new Error("Invalid timezone offset.");
    const offset = hours * 60 + minutes;
    return match[1] === "+" ? offset : -offset;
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

export function slackTime(input: string): { timestamp: number; text: string } {
    const args = input.trim().split(/\s+/);
    if (args.length !== 3 && args.length !== 4) {
        throw new Error("Use `/slacktime YYYY-MM-DD HH:MM TIMEZONE`.");
    }

    const dateMatch = datePattern.exec(args[0]!);
    const timeMatch = timePattern.exec(args[1]!);
    if (!dateMatch || !timeMatch) {
        throw new Error("Use a date like `2026-12-29` and a time like `13:00` or `1:00 PM`.");
    }

    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    const hourInput = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    const meridiem = args.length === 4 ? args[2]!.toUpperCase() : undefined;
    const zone = args[args.length - 1]!;

    if (year < 1 || month < 1 || month > 12 || day < 1 || hourInput > 23 ||
        (meridiem ? !["AM", "PM"].includes(meridiem) || hourInput < 1 || hourInput > 12 : hourInput > 23)) {
        throw new Error("The date or time is out of range.");
    }

    const date = new Date(wallTimeEpoch({ year, month, day, hour: 0, minute: 0 }));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day) {
        throw new Error("That calendar date does not exist.");
    }

    const hour = meridiem
        ? hourInput % 12 + (meridiem === "PM" ? 12 : 0)
        : hourInput;
    const value = { year, month, day, hour, minute };

    try {
        const timestamp = Math.floor(toEpoch(value, zone) / 1000);
        const monthName = new Intl.DateTimeFormat("en-US", {
            month: "long",
            timeZone: "UTC",
        }).format(new Date(wallTimeEpoch(value)));
        const time = `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
        const fallback = `${monthName} ${day}, ${year} at ${time} ${zone}`;
        return {
            timestamp,
            text: `<!date^${timestamp}^{date_short_pretty} at {time}|${fallback}>`,
        };
    } catch (error) {
        if (error instanceof RangeError) throw new Error("That timezone is not recognized.");
        throw error;
    }
}
