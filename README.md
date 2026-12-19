# Jqbot

Jqbot is a Hack Club Advent Day 4 welcome bot built with TypeScript, Node.js, Slack Bolt and dotenv. It welcomes newcomers and runs all features in CHANNEL_ID and, optionally, EXTRA_CHANNEL_ID.

[Try Jqbot in #jqseph](https://hackclub.slack.com/archives/C0CTY09BCRZ)

## Try it

- Join the channel to receive a welcome.
- Say "jqbot" anywhere in a message to hear its robot joke.
- Mention a band from src/bands.ts to ping the configured listener once in the thread. Matching ignores capitalization and uses whole names.
- Optionally mention the bot with `ping`, `hello` or `help`.

## Slack setup

Invite the bot to each channel. Enable both rows for a mix of private and public channels. In Event Subscriptions enable bot events and use the row matching the channel. Add the bot scopes under OAuth & Permissions and reinstall after changing scopes.

| Channel | Bot events | Bot scopes |
| --- | --- | --- |
| Private | member_joined_channel, message.groups | groups:read, groups:history, chat:write |
| Public | member_joined_channel, message.channels | channels:read, channels:history, chat:write |

Set BAND_ALERT_USER_ID to the recipient's Slack member ID in .env and on your host. Leaving it unset disables music alerts.

For optional mention commands add the app_mention event and app_mentions:read scope.

## Run locally

Use Node.js 26 and run `npm ci`. Put CHANNEL_ID and SLACK_BOT_TOKEN in a root .env file. Never commit .env.

- Socket Mode (default): enable Socket Mode, set SLACK_APP_TOKEN to an app token with connections:write and run `npm run dev`.
- Guide step 5 (HTTP): set SLACK_MODE=http and SLACK_SIGNING_SECRET, disable Socket Mode, run `npm run dev` and start `ngrok http 3000` separately. Set the Slack Events Request URL to the forwarding HTTPS URL followed by /slack/events and save after verification.

Run `npm test` and `npm run build` to check changes.

## Hosting and submission

Import the repo as a Node project on Vercel. Set CHANNEL_ID, EXTRA_CHANNEL_ID, SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET in project environment settings. The API handler always uses HTTP. Disable Socket Mode, point Slack Events to https://YOUR-DOMAIN/slack/events and verify. Test again after deployment.

For Advent, use a public demo channel with the public event settings, update CHANNEL_ID and the demo link, and confirm a volunteer has tested the welcome and mention replies. Check the GitHub repository is public before submitting.
