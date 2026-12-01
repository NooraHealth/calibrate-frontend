# Noora changelog

Changes Noora Health makes to the labelling page for support tickets (the ticket view). It is kept apart from Calibrate's own `CHANGELOG.MD` so that pulling in upstream never touches it.

How we release:

- Every change that a rater can see gets a version in `src/lib/noora/version.ts`, a line here, and a git tag `noora-v<version>`.
- The version and commit show at the foot of every ticket ("Ticket view v0.1.0 · 1a2b3c4"). Quote it when something looks wrong.
- To go back: in Vercel, promote the previous deployment (Deployments, the three dots, Promote or Instant Rollback). In git, `git revert` the release merge. To switch the new behaviour off without deploying, add `?noora_view=classic` to the address, or set `NEXT_PUBLIC_NOORA_VIEW=classic` in Vercel and redeploy.
- To see what a view is doing, add `?debug=1`.

Each entry has a note written for raters and the team, short enough to paste into Slack.

## v0.2.0 (not released)

Slack note: You can now find words in a ticket's chat and move around it from the keyboard. Type in the new "Find in chat" box (or press f) to see how many messages match and step between them with Enter. Press j for the next message and k for the previous one. The left and right arrow keys now change the case, like the up and down ones. A link ending in #t=... opens a ticket on one message, so you can send a colleague the exact spot.

For the team:

- Find in chat: needs two letters, reads the original text and the English translation, centres each match and lights it, opens a folded run when the match is in it, and leaves the cursor in the box. Enter and the arrow buttons step on, Shift+Enter steps back, Escape clears.
- `j` and `k` move through every message in time order, starting from the "Ticket opened" mark. `f` goes to the find box. None of them act while typing in a box or with Cmd, Ctrl or Alt held.
- Each move writes `#t=<message>` into the address, and a reload with it opens on that message. The timeline links from v0.1.0 still work.
- Left and right arrows change the case on ticket jobs, as up and down already did. The arrows are now ignored with Cmd, Ctrl or Alt held, so the browser's Back and Forward keep working. Other kinds of job keep their arrows as before.
- Version line and the key hints sit under each ticket; `?noora_view=classic` hides the find box and the keys.
- Ratings and their options are unchanged.

## v0.1.0 (not released)

Slack note: The timeline at the top of a ticket now works as a set of links. Click Opened, First reply, Probed, Escalated or Closed and the chat scrolls to that message and lights it for a moment. The address updates to match, so a link can be sent to a colleague. If the message is hidden in a folded run, it opens.

For the team:

- Timeline steps are buttons; each scrolls to its message and flashes it (a steady outline for readers who ask for less motion), moves keyboard focus there, and announces the jump to screen readers.
- `#ticket-step=probed` in the address opens a ticket at that step. The labelling page used to drop everything after `#` when it wrote the open item into the address on load, so a reloaded link never reached the step; it now keeps it while the item is unchanged.
- Version line at the foot of each ticket; `?debug=1` shows what every step points at; `?noora_view=classic` puts the old plain timeline back.
- Ratings and their options are unchanged.
