import { test } from "node:test";
import assert from "node:assert/strict";
import { mentionReply, nameReply } from "../src/mentions.ts";

const channels = new Set(["C1", "C2"]);

test("jqbot triggers the exact joke once in the channel or existing thread", () => {
    const text = "get it cuz jqbot like robot hah im so funny right guys";
    const msg = { channel: "C1", text: "hey Jqbot, jqbot!" };
    assert.deepEqual(nameReply(msg, channels), { text });
    assert.deepEqual(nameReply({ ...msg, thread_ts: "1" }, channels), { text, thread_ts: "1" });
    assert.equal(nameReply({ ...msg, text, bot_id: "B1" }, channels), undefined);
    assert.equal(nameReply({ ...msg, channel: "C3" }, channels), undefined);
    assert.equal(nameReply({ ...msg, text: "jqbotics" }, channels), undefined);
    assert.equal(nameReply({ ...msg, subtype: "message_changed" }, channels), undefined);
});

const event = { user: "U1", text: "<@BOT> PING ", ts: "2.0" };

test("ping starts a thread", () => {
    assert.deepEqual(mentionReply(event, "BOT"), { text: "Pong!", thread_ts: "2.0" });
});

test("greetings stay in the original thread", () => {
    const reply = mentionReply({ ...event, text: "<@BOT> hello", thread_ts: "1.0" }, "BOT");
    assert.equal(reply.thread_ts, "1.0");
    assert.match(reply.text, /<@U1>/);
});

test("help and unknown commands list available commands", () => {
    for (const command of ["help", "unknown"]) {
        assert.match(mentionReply({ ...event, text: "<@BOT> " + command }, "BOT").text, /hello.*ping.*help/);
    }
});

test("ignore self mentions", () => {
    assert.equal(mentionReply(event, "U1"), undefined);
});

import { welcome } from "../src/welcome.ts";

test("welcome tags a newcomer only in the configured channel", () => {
    const join = { channel: "C1", user: "U1" };
    assert.match(welcome(channels, join, "BOT"), /<@U1>/);
    assert.equal(welcome(channels, { ...join, channel: "C3" }, "BOT"), undefined);
    assert.equal(welcome(channels, join, "U1"), undefined);
});

import { bandAlert } from "../src/bands.ts";

test("band mentions ping once using the requested wording", () => {
    const msg = { channel: "C1", ts: "1", text: "PHONEBOY, good  kid and torr!" };
    assert.deepEqual(bandAlert(msg, channels, "U1"), {
        text: "whoa i love that band (<@U1> )", thread_ts: "1",
    });
    assert.equal(bandAlert({ ...msg, thread_ts: "0" }, channels, "U1").thread_ts, "0");
    assert.equal(bandAlert({ ...msg, channel: "C3" }, channels, "U1"), undefined);
    assert.equal(bandAlert({ ...msg, text: "torrent workbenches" }, channels, "U1"), undefined);
    assert.equal(bandAlert({ ...msg, bot_id: "B1" }, channels, "U1"), undefined);
});

test("both channels receive welcomes, jokes and band alerts", () => {
    for (const channel of ["C1", "C2"]) {
        const msg = { channel, user: "U1", text: "jqbot likes Phoneboy", ts: "1" };
        assert.match(welcome(channels, msg, "BOT"), /<@U1>/);
        assert.match(nameReply(msg, channels).text, /like robot/);
        assert.match(bandAlert(msg, channels, "U2").text, /<@U2>/);
    }
});
