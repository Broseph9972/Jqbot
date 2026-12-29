# Jqbot

Jqbot is a Hack Club Advent Day 4 welcome bot built with TypeScript, Node.js, Slack Bolt and dotenv. It welcomes newcomers and runs all features in CHANNEL_ID and, optionally, EXTRA_CHANNEL_ID.

[Try Jqbot in #jqseph](https://hackclub.slack.com/archives/C0CTY09BCRZ)

## Try it

- Join the channel to receive a welcome.
- Say "jqbot" anywhere in a message to hear its robot joke.
- Mention a band from src/bands.ts to ping the configured listener once in the thread. Matching ignores capitalization and uses whole names.
- Optionally mention the bot with `ping`, `hello` or `help`.
- Use `/slacktime` to post times or time ranges (like `/slacktime tomorrow 3:30 PM` or `/slacktime 2:00 PM - 4:30 PM GMT+5:30`) that each viewer sees in their own timezone. Inside a thread, mention the bot with `@Jqbot slacktime ...` instead (Slack blocks custom slash commands in threads). See [Slack time command](#slack-time-command) for syntax.

## Slack setup

Invite the bot to each channel. Enable both rows for a mix of private and public channels. In Event Subscriptions enable bot events and use the row matching the channel. Add the bot scopes under OAuth & Permissions and reinstall after changing scopes.

| Channel | Bot events | Bot scopes |
| --- | --- | --- |
| Private | member_joined_channel, message.groups | groups:read, groups:history, chat:write |
| Public | member_joined_channel, message.channels | channels:read, channels:history, chat:write |

Set BAND_ALERT_USER_ID to the recipient's Slack member ID in .env and on your host. Leaving it unset disables music alerts.

For optional mention commands (including `@Jqbot slacktime ...` in threads) add the `app_mention` bot event and `app_mentions:read` bot scope, and subscribe to `message.channels` / `message.groups` (or `message.im` for DMs) so thread events reach the app. For `/slacktime` timezone auto-detection (omitting the timezone) add the `users:read` bot scope.

## Slack time command

In your Slack app, add a slash command named `/slacktime`.

- **Socket Mode:** keep Socket Mode enabled; no Request URL is needed. The command is delivered over the existing Socket Mode connection using `SLACK_APP_TOKEN`.
- **HTTP mode / Vercel:** use `https://YOUR-DOMAIN/slack/events` as the command's Request URL. The existing Vercel rewrite forwards this path to `/api/events`. HTTP mode uses `SLACK_SIGNING_SECRET`.

### Required scopes and channel membership

- **`chat:write`** (and the `commands` scope) is required to post results. Results are posted publicly in the channel where the command is run, so **invite the bot to that channel first** (`/invite @jqbot`); otherwise Slack returns `not_in_channel`.
- **`users:read`** is optional but recommended: it lets the bot look up your Slack profile timezone (`users.info`) when you leave out a timezone (for example `/slacktime 3:30 PM`). Without `users:read`, inputs that omit a timezone receive a private message asking you to include one.
- Reinstall the app in your Slack workspace after adding or changing scopes.

### Syntax

```text
/slacktime [date] <time | start - end> [timezone]          # in a channel (or DM) message box
@Jqbot slacktime [date] <time | start - end> [timezone]    # inside a thread (type in the thread's reply box)
```

Every part except the time(s) is optional:

- **Time formats:** `3:30 PM`, `3:30pm`, `15:30`, or `3:30`. A time without AM/PM is read on the 24-hour clock (`3:30` means `3:30 AM`; use `3:30 PM` or `15:30` for the afternoon).
- **Time ranges:** separate start and end with `-` (or `–`) or `to`. End must be after start on the same day. If the start has AM/PM and the end omits it (`2:00 PM - 4:30`), the end's AM/PM is inferred. Use `tomorrow`'s date or two separate commands for overnight spans.
- **Date (optional):** defaults to **today** in the chosen timezone.
  - Keywords (case-insensitive, before or after the time): `today`, `tomorrow`, `yesterday`.
  - With year: `YYYY-MM-DD` or `YYYY/MM/DD` (`2026-12-29`).
  - Without year: `MM-DD` or `MM/DD` (`12-29`, `12/29`). Uses this year in the chosen timezone, or next year if that month/day has already passed.
- **Timezone (optional, goes at the end):** defaults to the invoking user's Slack profile timezone (requires `users:read`; never silently guessed otherwise).
  - **IANA names** (automatically handle daylight saving time): `America/New_York`, `Europe/London`, `Asia/Kolkata`.
  - **`GMT`/`UTC` offsets:** `UTC`, `GMT`, `GMT+05:30`, `GMT+5:30`, `GMT-5`.
  - **US abbreviations (fixed offsets, do not adjust for daylight saving time):** `EST` (−5), `EDT` (−4), `CST` (−6), `CDT` (−5), `MST` (−7), `MDT` (−6), `PST` (−8), `PDT` (−7). In summer use `EDT`/`CDT`/`MDT`/`PDT` (or an IANA name like `America/New_York`) for daylight time.
  - `IST` is intentionally not accepted because it can mean India, Ireland, or Israel. Use `GMT+5:30` or `Asia/Kolkata` instead.

### Examples

```text
/slacktime 3:30 PM                                # Today at 3:30 PM in your profile timezone
/slacktime 3:30 AM                                # Today at 3:30 AM in your profile timezone
/slacktime tomorrow 3:30 PM                       # Tomorrow at 3:30 PM in your profile timezone
/slacktime tomorrow 2:00 PM - 4:30 PM EST         # Tomorrow 2:00–4:30 PM EST (shown locally for everyone)
/slacktime 2:00 PM - 4:30 PM GMT+5:30             # Today's range in GMT+5:30
/slacktime 12-30 3:30 PM EST                      # Dec 30 at 3:30 PM EST (year omitted)
/slacktime 2026-12-29 13:00 Asia/Tokyo             # Explicit full date and IANA zone
/slacktime 15:00 12/30 Europe/London              # Date after time also works
```

### How display and errors work

- Successful results are posted using Slack's `<!date>` syntax, with `This is in your local timezone.` on the line below the time(s). Each person reading the message in Slack sees the time(s) converted to their local timezone and date (Slack uses the **device's OS timezone**, not the Slack Preferences timezone).
- **Threads:** Slack does **not** allow custom slash commands inside threads — typing `/slacktime` in a thread's reply box gets Slack's own `"/slacktime is not supported in threads"` notice and never reaches the bot. Instead, mention the bot in the thread: `@Jqbot slacktime 3:30 PM EST` (or `@Jqbot /slacktime 3:30 PM EST`). The bot posts the public `<!date>` result as a reply in that same thread, and private error messages also stay in that thread. Mentioning `@Jqbot slacktime ...` at a channel's top level replies in a thread on your message. Requires the `app_mention` bot event and `app_mentions:read` scope, and the bot must be a member of the channel.
- Text outside Slack's renderer (such as push-notification previews) shows the original timezone as fallback text.
- Invalid input (bad format, nonexistent calendar date, nonexistent DST spring-forward time, end before start, or missing timezone without `users:read`) sends a **private ephemeral message** with an explanation and examples — only visible to the person who ran the command.

## Run locally

Use Node.js 26 and run `npm ci`. Put CHANNEL_ID and SLACK_BOT_TOKEN in a root .env file. Never commit .env.

- Socket Mode (default): enable Socket Mode, set SLACK_APP_TOKEN to an app token with connections:write and run `npm run dev`.
- Guide step 5 (HTTP): set SLACK_MODE=http and SLACK_SIGNING_SECRET, disable Socket Mode, run `npm run dev` and start `ngrok http 3000` separately. Set the Slack Events Request URL to the forwarding HTTPS URL followed by /slack/events and save after verification.

Run `npm test` and `npm run build` to check changes.

## Hosting and submission

Import the repo as a Node project on Vercel. Set CHANNEL_ID, EXTRA_CHANNEL_ID, SLACK_BOT_TOKEN and SLACK_SIGNING_SECRET in project environment settings. The API handler always uses HTTP. Disable Socket Mode, point Slack Events to https://YOUR-DOMAIN/slack/events and verify. Test again after deployment.

For Advent, use a public demo channel with the public event settings, update CHANNEL_ID and the demo link, and confirm a volunteer has tested the welcome and mention replies. Check the GitHub repository is public before submitting.
