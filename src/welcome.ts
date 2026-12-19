export function welcome(channels: ReadonlySet<string>, event: { channel: string; user: string }, self?: string) {
    if (!channels.has(event.channel) || event.user === self) return;
    return `:wave: Welcome <@${event.user}>! What are you building?`;
}
