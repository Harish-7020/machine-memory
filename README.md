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
2. Switch between the two leg extensions. Compare the seat positions and previous weights. Star a machine to pin it to the top of its gym and **Find machine** results. Search across gyms by station, brand, exercise or resistance profile. Try `leg   extension` or `pin loaded`. A single match opens with Enter.
3. Try **Edit setup** → **Copy setup to a new machine**. Enter a new station or gym. The copy keeps setup notes and equipment defaults. Its history, session notes and drafts start empty and the star starts off.
4. In **Unilateral**, add a pair. Enter weight and reps on either side and use **L → R** or **R → L** to fill blank weights and reps on the other side. Enter 0 kg for no added load. Leave all fields empty on a side to skip it.
5. Enter RPE 8.5, switch to RIR, then enter 0. Add a **Session note** and save. Expand the entry to check both ratings. The note appears the next time you log that machine in the same mode.
6. Under **Machine history**, compare the latest session and open a chart date. **Edit session** lets you correct local values and notes. **Exit sample** returns to your own log.

## Local gym dashboard

Choose **Try sample data** → **Gym dashboard**. The **Gym** menu switches between Riverside and Downtown. The dashboard uses saved sessions in the selected gym. Drafts and Hevy previews stay out of the totals.

- Start with **4 weeks** or choose **7 days** or **12 weeks**. Each period includes today in your local time. The comparison uses the same number of days immediately before it. A day with two saved machine sessions counts as one training day and two machine logs.
- **Most used** ranks machines by logs in the period. Select a machine to return to its logger.
- **Recent records** groups improvements by session. For example, the Riverside sample has 13 records in 8 sessions over four weeks. Each side can earn its own record. Older sessions still establish the personal best to beat. Select a row to see the original sets.
- **Progress trends** needs at least two logs in the period for the same machine, mode, resistance profile and plate type. Choose peak weight, minimum assistance for assisted movements, or total reps. Left and right are tracked separately from their first to latest logged values. Select a chart date to open that session.
- **Not used lately** includes machines last logged at least 14 days ago and machines never logged. Its 7, 14 and 30 day options work independently of the dashboard period.

## Personal records and milestones

Open **Machine history** on the sample Hoist leg extension. Each side has its own record card. The heaviest load rose from 25 kg to 30 kg on both sides, a 20% increase. At 30 kg the left side went from 10 to 11 reps (+10%) and the right side from 11 to 12 (+9.1%). Select a card to open the session that set that best.

**Milestones** shows previous and new records, the set that earned each one, and links back to the original sessions. It also marks your first matching session, then 5, 10, 25, 50 and every 50 sessions after that. The gold badges in **All sessions** identify those entries.

- Records use saved local sets on one machine, separated by set mode, resistance profile and plate type. Unilateral sides have independent starting points. Skipped sides contribute no values.
- The first matching session for a side establishes its load baseline. Each new peak earns a weight record. For assisted bodyweight, the lowest assistance wins. If the starting load was zero, the card shows the change in kg.
- A rep record compares the best set at a given weight with the previous best at that same weight. The percentage on the card compares the first session’s best reps at the displayed load with the current best there. Ties preserve the original record date.
- Corrections and deletions recalculate the timeline. No separate record data is stored. Hevy previews and unsaved drafts never earn records.

**Plate history** appears when there are multiple plate choices for the selected setup. Try saving a sample chest press session with bumper plates. The chart stays on the newly saved plate type while the logger returns to its default. Browse older plate histories without changing the draft, today’s plates or the next target.

## Set a next-session target

In **Log sets**, choose **Set a rep goal** for one machine and mode. Pick a starting and top rep count. The initial 8–12 range is editable. Leave the kg increment blank for reps only. **Edit goal** lets you change the range or turn targets off. Copied setups start without goals.

Open **All sets** to compare the plan with the latest local session on that machine with the same mode, resistance profile and plate type. If there is no match, log a session to establish the starting point. **Fill target kg** only fills empty weight fields. You still enter the reps you complete and any effort ratings.

- The plan adds one rep to the set with the fewest reps below your upper limit, once per logged side. A tie goes to the earlier set. Skipped sides stay blank.
- A set logged at RPE 10 or 0 RIR keeps the whole plan at the recorded weights and reps. Ratings stay independent.
- A weight increase requires a configured increment, one load across all sets, complete left/right pairs and every set at or above your top rep count. The plan then returns to the starting reps. Load steps are available for pin-loaded machines, plate-loaded machines and cables, cable stacks, barbells and dumbbells.
- Each saved session keeps its target. A set counts when the row ID and weight match and the completed reps meet or exceed the target. History lists missed targets. Editing completed values updates the result. Changing the session’s plate type hides an incompatible comparison.

Try the sample **Hoist leg extension** for separate left and right rep targets. The sample **Impulse chest press** has an 8–10 rep goal and a 2.5 kg step. Both previous sets reached 10 or more reps at 45 kg, so its target is 47.5 kg × 8. Choose **Bumper** under **Plates used today** to see how the app handles a plate type without matching history.

Targets are optional, rule-based suggestions. Hevy previews and links never supply the inputs.

## How the log works

- **Machine defaults** are saved under **Edit setup**. The bilateral and unilateral buttons switch between separate drafts, including their plate selections and reminders. Selecting a machine with no current draft restores its default mode. For plate-loaded equipment, **Plates used today** changes just the current session.
- **Reuse kg & reps** fills empty weights and reps from the last local session with the same mode, resistance profile and plate type. Tapping a row’s previous values replaces that row’s weight and reps. Neither action changes effort ratings. RPE and RIR are independent and never converted or copied between sides.
- **Same load** compares reps only for pairs with the same set number and weight, such as L1 and R1 at 25 kg. It shows how many pairs were skipped because a side was missing or the weights differed. The **Total reps** chart includes all logged rows for each side. A dash means the side was skipped.
- The chart shows up to six recent sessions matching the mode, resistance profile and selected plate history. **All sessions** includes every setup on this machine.

## Hevy workout dashboard

Choose **View Hevy dashboard** on the welcome page or **Hevy history** beside your equipment. With no account, choose **Try sample data** and then **Hevy history** to see a practice dashboard. The preview uses synthetic sessions only.

- After you authorize read-only access, the dashboard opens even if your local machine log is empty. Training days count distinct local dates. Workouts count distinct Hevy workout IDs. Sets include warm-ups, timed sets and distance sets. Volume adds recorded nonnegative kg × reps when both values are available. Volume is summed before rounding, so adding rounded workout cards can give a slightly different result. Local sets never enter these totals.
- **7 days**, **4 weeks** and **12 weeks** include today. **All loaded** includes every loaded workout through now. The activity chart switches between workouts, sets and volume. The dashboard compares periods only when all pages have loaded successfully.
- The dashboard requests up to five pages of ten workouts at a time. **Load older** reads the next batch. **Stop** cancels the batch. **Refresh** starts again from the newest page. Partial totals are labeled. Overlapping pages count each workout once.
- Search workout and exercise names. Open a workout to inspect sets, RPE, duration and distance. Top exercises are ranked by distinct workouts, using exercise template IDs when available. Select an exercise to see its training dates.
- Use **Gym for this visit** in a workout to choose or type a gym. Select **Apply** and filter by that gym above the chart. Clear the label and apply again to remove it. Gym labels stay in memory. The app never guesses which station or side you trained. Machine-specific records, targets and setup notes use the separate local log.

## Optional Hevy integration

The authorizing account grants only [read-workout](https://developers.hevy.com/authentication). A running local instance needs OAuth credentials from its operator. Reviewers can use the sample workspace immediately. To test a separate local integration, use your own developer registration.

- In [Hevy OAuth apps](https://developers.hevy.com/apps), register the callback `http://localhost:3977/oauth/callback` exactly. Choose only **read-workout** and review the [developer terms](https://developers.hevy.com/terms).
- Click **Connect Hevy** on your local instance. Enter the client ID and secret locally or supply HEVY_CLIENT_ID and HEVY_CLIENT_SECRET as environment variables to the server. Keep credentials out of source code, screenshots and issue reports. If sign-in fails, the connection dialog gives a recovery step. The app does not show the raw token response.
- Authorize through Hevy. Select **Hevy connected** to browse ten workouts per page or disconnect. Search the current page by exercise or workout name. **Older** and **Newer** retain the search. **Refresh workouts** reloads the current page. **Clear search** restores results after an empty search. Set previews include duration and distance when supplied by Hevy.
- With a machine selected, choose **Compare with Hevy history** and select an exercise. You can also choose **Link Hevy exercise** from a saved local session. Comparisons and links last only for the current visit. Machine selection is manual. The app cannot determine a machine or a left/right assignment from set order.
- Use **Disconnect** to end the local server session. You can also revoke the grant in Hevy under Apps and AI plugins.

## Data and limitations

Local machines, drafts and sessions stay in this browser profile. Use **Data & privacy** to export or clear them. The export excludes Hevy data. Read [Privacy](PRIVACY.md) before connecting. Use one tab and a private computer. This server listens on loopback only and has no hosted multi-user mode.

The browser gets workout details through a local Node server. OAuth credentials and tokens stay in server memory for up to eight hours. Restarting the server requires a new sign-in. No webhooks, background sync, public feeds or model providers are used.

## Code and tests

- `server.mjs` handles the local server, OAuth state, token refresh and the read-only workout endpoint.
- `app.js` handles the interface, local logging and temporary comparisons.
- `targets.mjs` calculates matching history, next targets and results. `target-view.mjs` displays them and manages goal settings.
- `core.mjs` contains validation, sample workouts, equipment choices, draft handling, personal records, milestones, set comparisons and search logic.
- `dashboard.mjs` calculates usage, records and trends. `dashboard-view.mjs` and `dashboard.css` display the gym dashboard.
- `hevy-history.mjs` aggregates read-only workout pages. `hevy-view.mjs` displays temporary history and gym filters.
- `tests.mjs`, `dashboard.test.mjs` and `hevy-history.test.mjs` use Node’s test runner with sample sessions and simulated API responses. They need no account or network access.

Please use synthetic examples when reporting issues. Never include workout history, account identifiers, client secrets or tokens.
