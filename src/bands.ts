const bands = [
    "Phoneboy", "Couch Dog", "Benches", "Good Kid", "Ax and the Hatchetmen",
    "torr", "Trestles", "whytide", "glass beach", "INOHA", "Worry Club",
    "alexsucks", "Reverse Pathogen", "HUNNY", "Trueblood", "tsubi club",
    "Sisyfuss", "The Strokes",
].map(name => ({
    name,
    pattern: new RegExp("(?<![\\p{L}\\p{N}_])" + name.replaceAll(" ", "\\s+") + "(?![\\p{L}\\p{N}_])", "iu"),
}));

export function bandAlert(
    message: { channel: string; ts: string; text?: string; thread_ts?: string; subtype?: string | undefined },
    channels: ReadonlySet<string>,
    userId: string | undefined,
) {
    if (!channels.has(message.channel) || !message.text || "bot_id" in message) return;
    if (message.subtype && !["file_share", "thread_broadcast", "me_message"].includes(message.subtype)) return;
    if (!userId || !/^[UW][A-Z0-9]+$/.test(userId)) return;
    const text = message.text;
    if (!bands.some(({ pattern }) => pattern.test(text))) return;
    return {
        text: `whoa i love that band (<@${userId}> )`,
        thread_ts: message.thread_ts ?? message.ts,
    };
}
