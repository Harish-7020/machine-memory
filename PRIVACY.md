# Machine Memory privacy notice

This version runs on the operator’s computer at localhost. Use a private browser profile. It is an independent companion for Hevy.

## Information you enter

Machine names, gyms, pins, setup notes, session reminders, rep goals, weight increments, saved set targets, equipment, set values, effort ratings and drafts for each mode are saved in this browser’s local storage. Anyone with access to this profile can view them. Targets, results, personal records and milestones are calculated in this browser from the local log. Records and milestones are recalculated from saved sets each time the history is shown. Your export includes local goals and the targets saved with each session. The practice log is synthetic and stays in memory. Exit sample mode to access your own log. **Data & privacy** offers JSON export and deletion of your manually entered local log. Delete downloaded copies separately.

The local gym dashboard calculates usage, records and progress from the selected gym’s saved sessions in your browser. It makes no requests to Hevy and stores no separate history. Its filters reset on page reload.

## Optional Hevy connection

Hevy’s sign-in supplies an account identifier, username, profile thumbnail information and tokens. Machine Memory uses the username to display connection status and the tokens to request your workouts. It does not display the thumbnail. Only the read-workout permission is requested. Requested pages provide workout identifiers, exercise template identifiers, exercise and workout names, dates, weights, reps, duration, distance, set types and RPE for comparison. The app does not send local machine profiles or set entries to Hevy.

The local Node process keeps OAuth credentials and tokens in memory for a session of up to eight hours. Credentials provided through environment variables remain under the operator’s control. The optional Hevy history dashboard requests up to five workout pages at a time. The browser calculates totals and groups exercises locally. Any gym labels you apply to these workouts stay in memory for this visit. Your original Hevy account and workouts are unchanged.

The dashboard, its temporary labels, workout previews, comparisons and links remain in the current page’s memory and are excluded from the local export. Reloading the page or disconnecting clears them. No Hevy history is written to a database by the app.

## Your control

Choose **Disconnect** to end local access and clear temporary comparisons. Revoke the grant under Apps and AI plugins in Hevy to remove the integration from your account. Close or reload other open tabs to clear any older on-screen previews. Disconnecting leaves your manually entered log intact. Use **Clear my local log** to delete it separately.

The application has no built-in analytics, advertising, AI processing or third-party tracking. For software questions, open a repository issue without sharing account identifiers, secrets or workout details. For an account request, contact Hevy through its official support channels.
