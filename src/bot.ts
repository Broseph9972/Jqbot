import { App, HTTPReceiver } from "@slack/bolt";
import { mentionReply, nameReply } from "./mentions.js";
import { welcome } from "./welcome.js";
import { bandAlert } from "./bands.js";
import { slackTime } from "./slacktime.js";

export function createBot(http: boolean) {
    const { CHANNEL_ID: channel, EXTRA_CHANNEL_ID: extraChannel, SLACK_BOT_TOKEN: token, SLACK_APP_TOKEN: appToken,
        SLACK_SIGNING_SECRET: signingSecret } = process.env;
    if (!channel || !/^C[A-Z0-9]+$/.test(channel)) throw new Error("Set CHANNEL_ID in .env to your Slack channel ID.");
    const channels = new Set([channel]);
    if (extraChannel) {
        if (!/^C[A-Z0-9]+$/.test(extraChannel)) throw new Error("Invalid EXTRA_CHANNEL_ID.");
        channels.add(extraChannel);
    }
    if (!token?.startsWith("xoxb-")) throw new Error("Set SLACK_BOT_TOKEN in .env.");
    if (http && !signingSecret) throw new Error("HTTP mode requires SLACK_SIGNING_SECRET.");
    if (!http && !appToken?.startsWith("xapp-")) throw new Error("Socket Mode requires SLACK_APP_TOKEN.");

    const receiver = http ? new HTTPReceiver({
        signingSecret: signingSecret!,
        endpoints: ["/slack/events", "/api/events"],
        processBeforeResponse: true,
    }) : undefined;
    const app = receiver ? new App({ token, receiver }) :
        new App({ token, appToken: appToken!, socketMode: true });

    app.event("member_joined_channel", async ({ event, context, say }) => {
        const text = welcome(channels, event, context.botUserId);
        if (text) await say(text);
    });

    app.message(async ({ message, say }) => {
        const joke = nameReply(message, channels);
        if (joke) await say(joke);
        const alert = bandAlert(message, channels, process.env.BAND_ALERT_USER_ID);
        if (alert) await say(alert);
    });

    app.event("app_mention", async ({ event, say, context }) => {
        if (!channels.has(event.channel)) return;
        const reply = mentionReply(event, context.botUserId);
        if (reply) await say(reply);
    });

    app.command("/slacktime", async ({ ack, command, client }) => {
        await ack();
        let userTimeZone: string | undefined;
        try {
            const info = await client.users.info({ user: command.user_id });
            userTimeZone = info.user?.tz;
        } catch {
            userTimeZone = undefined;
        }
        let result: ReturnType<typeof slackTime>;
        try {
            result = slackTime(command.text, userTimeZone);
        } catch (error) {
            const detail = error instanceof Error ? error.message : "Invalid date, time, or timezone.";
            await client.chat.postEphemeral({
                channel: command.channel_id,
                user: command.user_id,
                text: `${detail}\nExamples: \`/slacktime 3:30 PM EST\`, \`/slacktime tomorrow 2:00 PM - 4:30 PM GMT+5:30\`, or \`/slacktime 15:00 America/New_York\`.`,
            });
            return;
        }

        await client.chat.postMessage({
            channel: command.channel_id,
            text: result.text,
            mrkdwn: true,
        });
    });
    return { app, receiver };
}
