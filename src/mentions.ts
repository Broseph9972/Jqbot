export function nameReply(
    message: { channel: string; text?: string; thread_ts?: string; subtype?: string | undefined },
    channels: ReadonlySet<string>,
) {
    if (!channels.has(message.channel)) return;
    if ("bot_id" in message || !message.text) return;
    if (message.subtype && !["file_share", "thread_broadcast", "me_message"].includes(message.subtype)) return;
    if (!/(?<![\p{L}\p{N}_])jqbot(?![\p{L}\p{N}_])/iu.test(message.text)) return;
    const text = "get it cuz jqbot like robot hah im so funny right guys";
    return message.thread_ts ? { text, thread_ts: message.thread_ts } : { text };
}

export function mentionReply(
    event: { user?: string; text: string; thread_ts?: string; ts: string },
    botUserId: string | undefined,
) {
    if (!event.user || event.user === botUserId || !botUserId) return;
    const command = event.text.replace(`<@${botUserId}>`, "").trim().toLowerCase();
    let text: string;
    switch (command) {
        case "ping":
            text = "Pong!";
            break;
        case "":
        case "hi":
        case "hello":
            text = `Hey <@${event.user}>! I'm alive! Try mentioning me with \`help\`.`;
            break;
        default:
            text = "Mention me with \`hello\` for a greeting, \`ping\` to check I'm online, or \`help\` for this list.";
    }
    return { text, thread_ts: event.thread_ts ?? event.ts };
}
