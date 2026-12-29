import { test } from "node:test";
import assert from "node:assert/strict";
import { runSlackTime, slackTimeMentionInput } from "../src/slacktime.ts";

function makeClient(overrides = {}) {
    const calls = { message: [], ephemeral: [], userInfo: 0 };
    const client = {
        users: {
            info: async () => { calls.userInfo++; return { ok: true, user: { tz: "America/New_York" } }; },
        },
        chat: {
            postMessage: async (msg) => { calls.message.push(msg); return { ok: true }; },
            postEphemeral: async (msg) => { calls.ephemeral.push(msg); return { ok: true }; },
        },
        ...overrides,
    };
    return { client, calls };
}

test("recognizes @Jqbot slacktime mentions (with or without slash) for threads", () => {
    assert.equal(slackTimeMentionInput("<@BOT> slacktime 3:30 PM EST", "BOT"), "3:30 PM EST");
    assert.equal(slackTimeMentionInput("<@BOT> /slacktime tomorrow 3:30 PM EST", "BOT"), "tomorrow 3:30 PM EST");
    assert.equal(slackTimeMentionInput("slacktime 15:00 UTC <@BOT>", "BOT"), "15:00 UTC");
    assert.equal(slackTimeMentionInput("<@BOT> SLACKTIME 3pm GMT", "BOT"), "3pm GMT");
    assert.equal(slackTimeMentionInput("<@BOT> slacktime", "BOT"), "");
});

test("ignores non-slacktime mentions, other users, and partial word matches", () => {
    assert.equal(slackTimeMentionInput("<@BOT> ping", "BOT"), undefined);
    assert.equal(slackTimeMentionInput("<@BOT> hello", "BOT"), undefined);
    assert.equal(slackTimeMentionInput("<@BOT> help", "BOT"), undefined);
    assert.equal(slackTimeMentionInput("<@BOT> slacktimer 3pm", "BOT"), undefined);
    assert.equal(slackTimeMentionInput("<@OTHER> slacktime 3pm", "BOT"), undefined);
    assert.equal(slackTimeMentionInput("<@BOT> slacktime 3pm", undefined), undefined);
});

test("posts inside the thread with thread_ts as a single public message", async () => {
    const { client, calls } = makeClient();
    const text = slackTimeMentionInput("<@BOT> slacktime 3:30 PM EST", "BOT");
    await runSlackTime({ client, text, userId: "U1", channelId: "C1", threadTs: "1735400000.000100" });

    assert.equal(calls.message.length, 1);
    assert.equal(calls.ephemeral.length, 0);
    assert.equal(calls.message[0].thread_ts, "1735400000.000100");
    assert.equal(calls.message[0].channel, "C1");
    assert.match(calls.message[0].text, /\nThis is in your local timezone\.$/);
});

test("posts at top level of the channel (no thread_ts) when run from /slacktime outside a thread", async () => {
    const { client, calls } = makeClient();
    await runSlackTime({ client, text: "3:30 PM EST", userId: "U1", channelId: "C1" });

    assert.equal(calls.message.length, 1);
    assert.equal(calls.ephemeral.length, 0);
    assert.equal("thread_ts" in calls.message[0], false);
});

test("errors stay private and in-thread, and never also post publicly", async () => {
    const { client, calls } = makeClient();
    await runSlackTime({
        client,
        text: slackTimeMentionInput("<@BOT> slacktime not a time", "BOT"),
        userId: "U1",
        channelId: "C1",
        threadTs: "1735400000.000100",
    });

    assert.equal(calls.message.length, 0);
    assert.equal(calls.ephemeral.length, 1);
    assert.equal(calls.ephemeral[0].thread_ts, "1735400000.000100");
    assert.equal(calls.ephemeral[0].user, "U1");
    assert.match(calls.ephemeral[0].text, /@Jqbot slacktime/);
});

test("empty mention like '@Jqbot slacktime' explains usage privately instead of posting", async () => {
    const { client, calls } = makeClient();
    await runSlackTime({ client, text: "", userId: "U1", channelId: "C1", threadTs: "99.1" });
    assert.equal(calls.message.length, 0);
    assert.equal(calls.ephemeral.length, 1);
});

test("uses caller's Slack profile timezone when omitted, and asks for one if users.info fails", async () => {
    const { client, calls } = makeClient();
    await runSlackTime({ client, text: "3:30 PM", userId: "U1", channelId: "C1", threadTs: "99.1" });
    assert.equal(calls.message.length, 1);
    assert.match(calls.message[0].text, /America\/New_York/);

    calls.message.length = 0;
    client.users.info = async () => { throw new Error("missing_scope"); };
    await runSlackTime({ client, text: "3:30 PM", userId: "U1", channelId: "C1", threadTs: "99.1" });
    assert.equal(calls.message.length, 0);
    assert.equal(calls.ephemeral.length, 1);
    assert.match(calls.ephemeral[0].text, /timezone/i);
});
