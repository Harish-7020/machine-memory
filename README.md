# Machine Memory

**Remember every gym.** Save the setup and previous sets for the exact machine in front of you. Keep a second leg press at another gym separate, even if both exercises share a name in Hevy.

An independent, single-user companion for Hevy. This local version is for evaluation on your computer. It does not create or edit Hevy workouts.

## Try it in a minute

Install Node.js 22 or later. Download or clone this repository and run the following commands in its folder. No package installation is needed.

```sh
npm test
npm start
```

Open [localhost:3977](http://localhost:3977) in your browser. On Windows, double-click **Start Machine Memory.cmd** to start the server. Keep the server running while using the app.

1. Switch the example between the two machines, then choose **Try sample data**. The practice log is separate from your real log and resets when you reload.
2. Switch between two leg extension stations. Look at the saved seat positions and previous weights. Change the gym to see a different inventory, or use **Find machine** to search across all gyms by brand, station, machine or resistance type. Press Enter for a single match.
3. Tap a previous set to reuse its load and reps. **Reuse kg & reps** fills blank weights and reps for the whole session, keeping the effort ratings you enter today. Try **Unilateral**, add a pair and edit L1 and R1 separately. **Copy left to right** fills only blanks. Leave every field on a side blank to skip it. Enter 0 kg for no added load.
4. Enter RPE 8.5, switch to RIR, then enter 0. Save and expand the session. Both ratings are preserved without conversion. Switch between peak weight and total reps in the chart. Select a date to inspect that session. **Edit session** corrects local set values without touching the current draft, session date or Hevy history.
5. Try a plate-loaded machine. Set a default plate type, then choose another for today’s session. **Exit sample** to return to your own log.

## Optional Hevy integration

The authorizing account grants only [read-workout](https://developers.hevy.com/authentication). A running local instance needs OAuth credentials from its operator. Reviewers can use the sample workspace immediately. To test a separate local integration, use your own developer registration.

- In [Hevy OAuth apps](https://developers.hevy.com/apps), register the callback `http://localhost:3977/oauth/callback` exactly. Choose only **read-workout** and review the [developer terms](https://developers.hevy.com/terms).
- Click **Connect Hevy** on your local instance. Enter the client ID and secret locally or supply HEVY_CLIENT_ID and HEVY_CLIENT_SECRET as environment variables to the server. Keep credentials out of source code, screenshots and issue reports.
- Authorize through Hevy. Browse ten workouts per page. Search the current page by exercise or workout name. **Older** and **Newer** retain the search. **Refresh workouts** reloads the current page.
- With a machine selected, choose **Compare with Hevy history** and select an exercise. You can also choose **Link Hevy exercise** from a saved local session. Comparisons and links last only for the current visit. Machine selection is manual. The app cannot determine a machine or a left/right assignment from set order.
- Use **Disconnect** to end the local server session. You can also revoke the grant in Hevy under Apps and AI plugins.

## Data and limitations

Local machines, drafts and sessions stay in this browser profile. Use **Data & privacy** to export or clear them. The export excludes Hevy data. Read [Privacy](PRIVACY.md) before connecting. Use one tab and a private computer. This server listens on loopback only and has no hosted multi-user mode.

The browser gets workout details through a local Node server. OAuth credentials and tokens stay in server memory for up to eight hours. Restarting the server requires a new sign-in. No webhooks, background sync, public feeds or model providers are used.

## Code and tests

- `server.mjs` handles the local server, OAuth state, token refresh and the read-only workout endpoint.
- `app.js` handles the interface, local logging and temporary comparisons.
- `core.mjs` contains validation, sample workouts, equipment choices, peak-load and search logic.
- `tests.mjs` uses Node's test runner and simulated API responses. It needs no account or network access.

Please use synthetic examples when reporting issues. Never include workout history, account identifiers, client secrets or tokens.
