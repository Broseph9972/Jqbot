import { App, HTTPReceiver } from "@slack/bolt";
import { mentionReply, nameReply } from "./mentions.js";
import { welcome } from "./welcome.js";
import { bandAlert } from "./bands.js";
import { runSlackTime, slackTimeMentionInput } from "./slacktime.js";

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

    app.event("app_mention", async ({ event, say, client, context }) => {
        const timeInput = slackTimeMentionInput(event.text, context.botUserId);
        if (timeInput !== undefined) {
            if (!event.user || event.user === context.botUserId) return;
            await runSlackTime({
                client,
                text: timeInput,
                userId: event.user,
                channelId: event.channel,
                threadTs: event.thread_ts ?? event.ts,
            });
            return;
        }
        if (!channels.has(event.channel)) return;
        const reply = mentionReply(event, context.botUserId);
        if (reply) await say(reply);
    });

    app.command("/slacktime", async ({ ack, command, client }) => {
        await ack();
        await runSlackTime({
            client,
            text: command.text,
            userId: command.user_id,
            channelId: command.channel_id,
        });
    });
    return { app, receiver };
}
