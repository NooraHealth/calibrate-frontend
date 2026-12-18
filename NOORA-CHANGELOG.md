# Noora changelog

Changes Noora Health makes to the labelling page for support tickets (the ticket view). It is kept apart from Calibrate's own `CHANGELOG.MD` so that pulling in upstream never touches it.

How we release:

- Every change that a rater can see gets a version in `src/lib/noora/version.ts`, a line here, and a git tag `noora-v<version>`.
- The version and commit show at the foot of every ticket ("Ticket view v0.1.0 · 1a2b3c4"). Quote it when something looks wrong.
- To go back: in Vercel, promote the previous deployment (Deployments, the three dots, Promote or Instant Rollback). In git, `git revert` the release merge. To switch the new behaviour off without deploying, add `?noora_view=classic` to the address, or set `NEXT_PUBLIC_NOORA_VIEW=classic` in Vercel and redeploy.
- To see what a view is doing, add `?debug=1`.

Each entry has a note written for raters and the team, short enough to paste into Slack.

## v0.7.0 (not released)

Slack note: The ticket review page has a new, calmer layout. Each case is now answered in a few short steps (the user's message, the summary, each response, then the comparison), with all the questions of a step on screen together and one blue button, Continue, to move on. The part of the ticket a step is about is marked "Reviewing now". The list of cases opens from the "Case n of N" button in the top row. When clinical accuracy is not Sendable, or communication quality is not Good, you can tap the reasons instead of typing them. "Use one review for both" now sits with the questions. Your answers still save as you go, and you can still skip a question and come back to it.

For the team:

- Applies to every ticket job a labeller answers, running ones included. The reviewer's own read-only view and every other kind of job are unchanged. Nothing changes in what is saved or sent, with one addition: tapped reasons are written into the answer's ordinary comment as a first line `Reasons: A; B`, with anything typed on the lines after (`src/lib/reasonChips.ts`). They are offered only where the job shows a reason box for that question.
- Stages: `src/lib/questionStages.ts` groups the questions by the heading they already sit under (`TICKET_SECTIONS`), so a rubric with other headings gets other stages and one with none gets a single stage. `QuestionStages.tsx` draws the row of stages, every question of the open stage, a review view that lists what is left, and the one main button. A picked answer has one look (blue, with a tick) whatever its rubric colour.
- Page: `ReviewTopBar.tsx` (case switcher, save status, Help, Settings) replaces the header; `CaseDrawer.tsx` holds the unchanged `TicketCaseList` (new `variant="drawer"`); the questions column is a fixed 440px and no longer folds or drags; `CaseExtras.tsx` turns the comment box and the flag tick box into two quiet links at the bottom of each stage; `SummaryCard.tsx` shows the summarized query above its two questions.
- The two columns of the review page are divided by a handle the reader drags (`calibrate:review-questions-width`, 32 percent to start). Case details is a card as in the mockup: the timeline, plain tabs, and every fact as a label and its value (`allFacts` in `TicketInfoTabs.tsx`, with the condition in plain words and the opened and closed times).
- Ticket: `TicketBand` takes `compact` (id chip, Find, title, facts, flag chips, and a "Case details" link that opens the timeline and the three tabs); `TicketItemPane` takes `review={{ focus }}` and marks and scrolls to that part, and shows the two responses side by side while they are compared.
- First visit: one card with three points and one button (`LabellingJobIntro` `review` prop). The step-by-step walkthrough no longer runs on ticket jobs; `buildTicketTour` is left in place but unused.
- Not done yet: the phone layout is the same parts stacked (the mockup's phone design is a later round), and the old `QuestionSteps`, `CannotRateBlock`, `JobSettingsMenu` and `usePaneFolds` are no longer used by the page but are left in the code.
- To go back: revert this release's merge, or promote the previous deployment in Vercel.

## v0.6.9 (not released)

Slack note: The question "Symptoms or concerns reported by the user" now asks which symptoms. When you answer Yes, a box appears: "Which symptoms or concerns were reported?" Write them there, for example fever, bleeding or baby not feeding. It is needed before the answer counts as finished. When you answer No, there is no box.

For the team:

- New `src/lib/symptomsQuestion.ts`: finds the question by its name and gives the comment box of that one question a mode that follows the answer (required on Yes, hidden on No or before an answer). Every other question keeps the mode its label was given.
- The symptoms are saved as the comment of the answer, the same field every question's reason uses, so nothing changes in the backend and exports read it from there. Changing the answer from Yes to No clears the text.
- The rule reads the question by name in whatever job is open, so jobs already running get the box too, not only new ones. An answer saved before this release keeps its Yes with no symptoms and is not asked again unless the rater changes it. The wording of the box (`reasonLabel`, `reasonPlaceholder`, `reasonNeededText`) is carried on the step in `buildSteps`.

## v0.6.8 (not released)

Slack note: The switch on tickets with two different responses now reads "Use one review for both", and once it is on the review says "One review applies to both". Nothing else changes: you still see the same response text, and turning it on still saves the same answers for both responses.

For the team:

- Strings only: `SIMILAR_QUESTION` in `TicketItemPane.tsx` and the note in `EvaluatorsPane` (`AnnotationJobView.tsx`). Saved answers, the "Very similar responses, rated once" note and the reload logic are untouched.

## v0.6.7

Slack note: When a ticket has two different responses, you now see the question "Do you see these two responses as similar?" with a switch. If you turn it on, you answer the questions once and the same answers are saved for both responses. When the wording is very close you see one response, and "See what differs between the two" shows both with the changed words underlined. When the responses differ a lot, both stay on screen with the differences underlined.

For the team:

- New `src/lib/similarResponses.ts`: `wordSimilarity` (twice the words shared in order over all words, 0 to 1), `diffTexts` (marks the words each text lacks), `responseToShow` (the response with more words, Response 1 on a tie), `SIMILARITY_THRESHOLD` (0.85) and `SIMILAR_RESPONSE_NOTE`. It reads any script, including Devanagari.
- `TicketItemPane` takes an optional `similar` prop. The switch is offered for every ticket with two responses that are not identical, in a rater's own view only. At 0.85 or more a single response is shown; below it both are shown with the differences underlined.
- `AnnotationJobView` treats a ticket with the switch on like an identical one: only the shared questions are asked, Response 1 answers are copied to Response 2, and both comparison questions carry the note "Very similar responses, rated once". That note is what analysis reads to tell these tickets apart, and it is what restores the switch on a reload. Turning the switch off removes those notes and keeps the copied answers.
- Identical responses behave exactly as before.

## v0.6.6 (not released)

Slack note: Three small changes to the ticket page. The four-colour band under the top row now fills in as you finish cases, with a small dot at a quarter, half and three quarters that shows a short thank-you when you point at it. Dots you have not reached yet are faded and say how many cases are left, and "n of N cases" sits right under where the filled band ends. You also get a thank-you message at the bottom of the screen when you pass each of those points and when you finish. In the case list, the filter now opens with every section folded, so it no longer covers the list. And the questions column opens narrower, starting exactly under the 75 percent dot; you can still drag it, and a width you chose before stays as it is.

For the team:

- Progress: on a ticket job a labeller answers, `ProgressBand` replaces the green "Cases done" bar and the plain brand stripe. Each of the four colour segments fills over 25 percent of cases done; dots at 25, 50 and 75 percent hold a gradient between the two neighbouring colours and carry the same message as the toast once reached. Unreached dots are faded and say "Yet to sprout / pop / launch: N more cases to a quarter / halfway / three quarters" (`milestoneDotMessage`). The "n of N cases" label sits under the end of the fill. Other labelling jobs keep the green bar.
- Toasts: `useMilestoneToasts` shows one sonner toast (bottom centre) when completed cases cross 25, 50, 75 or 100 percent. It never fires on load (the first count is the baseline), shows only the highest milestone if one save crosses several, and remembers each milestone once per job in this browser (`calibrate:labelling-milestones:<job uuid>`). Copy lives in `src/lib/noora/milestones.ts`.
- Filter: every group in the case-list filter starts folded, headers say "None chosen" or "N chosen", a group with ticks opens itself, and an opened group scrolls inside 150px.
- Dividers: every draggable divider (`ResizeHandle`) has a wider invisible grab area, and `useMouseDrag` turns text selection off while dragging (needed in Safari). Unreached dots now name their target, for example "15 more cases to three quarters".
- Width: `JobItemColumns` takes `initialRightPercent`; ticket jobs set `alignToProgressBand`, which measures the band and puts the column's left edge exactly under the 75 percent dot at any window size (25 percent is the fallback; was 40). A width saved by dragging still wins.

## v0.6.5 (not released)

Slack note: Two small things and one new option. There is now a small clipboard button next to "Ticket n of N" that copies the full ticket ID. When a chat summary or profile summary is missing, the note says so in italics instead of looking like real text. And under the questions there is a new tick box, "See something wrong? Or this ticket can't be rated?". Tick it and write a reason (the reason is required): the questions turn grey and become optional, and the case counts as finished once the reason is saved. Flagged cases show a small flag in the list and can be found with the new Flagged choice in the filter.

For the team:

- Flag: a ticket job a labeller answers (`autosave`) gets `CannotRateBlock` under the questions. The flag rides on the row-level annotation entry (`evaluator_id: null`) beside the comment, as `value: { comment, cannot_rate: true, cannot_rate_reason }`; it is sent whole on every save of that entry and left out when unticked. **The backend must accept `cannot_rate` and `cannot_rate_reason` on that entry and count a flagged item as complete without evaluator answers, or saving a flag is refused.** Until it does, ticking the box on the live page fails to save.
- A flagged ticket needs only its reason: `canSaveItem`, `itemCompleted`, the next-unfinished search and the required-reason check all skip the evaluators while the flag is on. A ticket flagged with no reason is not left (`navigateTo` marks the box red instead), and the quiet autosave waits for the reason.
- Case list: `CaseRow.flagged` draws a flag before the title; `FlagFilter` gains `flagged` ("Flagged") in the Emergency and escalation group. The reviewer's own read-only view shows the flag and its reason (`flag-note`).
- `TicketNav.ticketId` adds the copy button to the band's switcher (`copy-ticket-id-band`); the case list still has its own hover button.
- `TicketPanelNote.placeholder` is true when the turn carries `placeholder: true` or the text begins "Nothing here" (`isNothingHereNote`); the summary and profile cards draw such a note in italics, and a placeholder summary never titles a case in the list.

## v0.6.4 (not released)

Slack note: The list of cases now has more filters behind the funnel button. You can narrow it by country and by Emergency and Escalated flags, on top of the condition filter that was already there. You can tick several choices in each group, and the Show N cases button is always in view, so there is no scrolling down to apply. The filters you applied show as small chips above the list, each with an x, and Clear all removes them. The case header now also shows an Emergency flag next to the country, condition area and language, beside Escalated. The Previous and Next arrows, the arrow keys and "next case" after saving now follow the filtered list, and the ticket header says "Ticket 2 of 5" for the filtered list. A case with no chat summary is now titled by the first message, not by "Nothing here".

For the team:

- Filters are multi-select: within a group a case matches any ticked choice, across groups it must match every group that has something ticked, and an empty group is no filter (`CaseFilters` holds `conditions`, `countries`, `flags` as lists). The panel keeps a draft with a fixed header (Clear all) and footer (Cancel, Show N cases); only the options scroll. `TicketBand` gains an Emergency chip (`flag-emergency`).
- New `src/lib/caseFilters.ts`: `filterCases` is the one rule for which cases the list, the arrows and the keys use. the flag choices are just Emergency (the case has an emergency-tagged message) and Escalated (it was escalated); a case with both matches either. `flagOrder` is still returned by `ticketRowSummary` but no filter uses it.
- `ticketRowSummary` now also returns `country`, `emergency`, `escalated` and `flagOrder`, and skips a "Nothing here" summary note when choosing the row title (`isNothingHereNote`). The note itself still shows in the Full chat summary tab.
- `TicketCaseList` no longer owns its filters: `AnnotateView` holds them and passes `shown`, `filters` and `onFiltersChange`. A filter that hides the open case opens the first case it leaves in; an answered case stays in the Unfinished list until another case is opened.
- The All, Unfinished and Finished tab counts follow the other filters and the search (the "N of M done" progress line stays overall).
- The filter panel folds its groups (Condition starts folded and opens by itself once something in it is ticked), the numbers beside each choice follow what is ticked in the other groups, and the buttons use the page's blue. The Emergency flag, its filter and its count now read only the messages while the ticket was open, not earlier chats.
- A ticket with no closing time (still open when the data was pulled) now ends in "Ticket still open" instead of an untimed "Ticket closed" mark, so the chat and the timeline agree.
- Other jobs and the reviewer's own view step through every item as before.

## v0.6.3 (not released)

Slack note: A picture, a video or a voice note kept inside the ticket now shows in the chat. Pictures and videos are shown as they are, with no description. A voice note has a player, and under it a transcript in the language spoken with the English translation first. A file that is missing, too big (over about 6 MB) or not a plain photo, video or audio type still shows the "cannot be played here" line, and so do documents.

For the team:

- New `src/lib/ticketMedia.ts` (`inlineMediaSrc`, `MAX_INLINE_BASE64_CHARS`): builds the `data:` address from `media.data`. Allowed: `image/jpeg`, `png`, `webp`; `audio/ogg`, `mpeg`; `video/mp4`, `webm`. The type must match the turn's kind; never SVG; plain base64 only; 8 MB of text at most.
- `TicketMedia` gains `inlineSrc`, `transcript` and `transcriptEnglish`. The two transcript fields are read for audio only, so a picture or video never shows words. `transcriptEnglish` is null when it equals the transcript.
- `MessageMedia` in `TicketItemPane.tsx` draws the file and the transcript box ("Transcript (automatic)"). It falls back to the old line when there is no usable file or the file fails to load. There is no server media route and no English switch.
- Items without media are unchanged.

## v0.6.2 (not released)

Also: the "Question n of N" header and the Hide questions button stay fixed at the top of the questions column; the questions scroll underneath instead of showing above them. The three groups at the top (Overview, Timeline, tabs) share one background; the open tab is a flat blue underline with no box, and the search box keeps what you typed visible when there are no matches. Text sizes on the ticket page are now one scale: 14px for the case list titles, messages, tabs and questions, and 12px for small details such as times and labels. The page header is more compact, with equal space around the logo. The timeline now shows "Probed" (a speech bubble with a question mark) instead of "First reply".

Questions panel: each section is its own white card with a tinted heading and an "n of m" count, and a tick once it is complete. Only the section you are in is open; the others fold to one line with an arrow, still listing the questions already answered in them, and clicking the heading jumps to its first unanswered question. Each section is outlined with rounded corners and a darker heading so the groups are easy to tell apart. Answered questions show a green tick and the answer as a coloured tag. The open question is its own block with a blue bar, "Question n" above it, and a dot in each option's colour. A section is drawn once even when an older job lists its questions apart. The Comments box has its own margin. The Overview row now starts with the country when the ticket has one.

Questions: "How the MSE handled it" is gone. "Medical officer escalation required" now sits under "The user's message", and probing is asked under each response ("Response 1 – Probing needed and done", "Response 2 – ..."). Those two questions still have to be added in Calibrate; until then an old "Probing needed and done" question stays where Calibrate lists it. The page puts the questions in that order itself; the evaluators in Calibrate are unchanged.

Slack note: The top of each ticket is tidier. "Overview" now sits on one row with the condition area, language and flags right after it, and "Ticket n of N" with the search icon next to them. The timeline has more room and a clearer date. The three tabs under it (Case details, Full chat summary, Profile) are always there, work like browser tabs, and say "None" when there is nothing to show. The arrow that hid them is gone.

For the team:

- Overview is one non-wrapping row: label and `Chips` (the only part that scrolls sideways) on the left, the switcher, a divider and find grouped on the right (`ml-auto`). The date sits beside the time on each timeline step, and the band has no padding below the tabs.
- Timeline: more space around it, and the date under each time is larger and darker.
- `TicketInfoTabs`: all three tabs are always drawn; an empty one shows "None". The open tab shares the panel's background, the closed ones sit lower on a tinted strip with a thin line between two closed tabs. The hide arrow, `ticket-info-toggle` and the `calibrate:ticket-info-hidden` browser setting are removed. Case details are larger and more spaced; summary and profile text is dark blue-green.

## v0.6.1 (not released)

Slack note: The top of each ticket now has two labelled parts. "Overview" holds the condition area (written out in full, such as Hypertension), the language and the flags, with Previous and Next arrows, "Ticket n of N" and the search icon at the right. "Timeline" shows every step with its date under the time, even when it all happened on one day.

For the team:

- Band: an Overview line (label left; `TicketSwitcher` and Find right) above the chips, and a Timeline label before the steps. `TicketBand` takes `nav` again (`TicketNav`), passed `ItemPane` to `TicketItemPane` from `AnnotationJobView`; the arrows are disabled while the walkthrough runs, like the keyboard arrows.
- The area chip uses `conditionName`, the same names as the case list and its filter, instead of the stored code with underscores removed.
- Every timeline step shows `dayMonth` under its time; the old rule that hid the day for the opening day is gone.

## v0.6.0 (not released)

Slack note: The ticket page is rearranged. The case list is a fixed width with a clear "Hide cases" button, and "Hide questions" does the same on the right. At the top of each ticket you now see the area, language and flags, then a timeline with icons and the time between each step. Under it are three tabs: Case details, Full chat summary and Profile. Translations are always shown, so the English switch is gone. The two responses sit in one box that you can show stacked or side by side. When the two responses are exactly the same you answer the response questions once. There is no Next case button at the top any more: pick the next case from the list. A clipboard icon on each row copies the ticket ID.

For the team:

- Case list: fixed 320px, not resizable (`TicketCaseList`). Hide and Show are one shared labelled button (`PaneFoldButton`) on both sides.
- Band: Area (green), Language, Escalated and Probed chips; timeline of icons and times with a `gapLabel` between steps; no title, position, Previous/Next, "Not answered" or ID chip. Case details (State, due date, time until due, trimester) moved into the first of three tabs (`TicketInfoTabs`); summary and profile moved there from the questions panel (`TicketContextCard` is no longer drawn).
- Translations are always shown; `showEnglish` is gone from the pane and from Find.
- Responses box (`ticket-responses`): Stacked by default, Side by side remembered in the browser; one response when they match (`responsesAreIdentical`).
- Identical responses: Response 2 and the two comparison questions are not asked. Answers and reasons given on Response 1 are saved for Response 2 as well (`src/lib/identicalResponses.ts`). The comparison questions are saved with the note "Exact same response so cant be compared" and the answer row whose name says the responses are the same. If the comparison evaluator has no such row, nothing can be saved for it and it is not required.
- Needs Calibrate (not in this change): the "Exact same response" row on the two comparison evaluators, and "No query" on the Urgency question. Both mean new evaluator versions and new jobs.
- Not changed: the questions themselves, the probing question, the right panel's own look.

## v0.5.6 (not released)

Slack note: The header above the questions no longer gets cut off: it shows the question number on one line and "Saves as you go" under it. The colours of the messages sit right at the bottom of the chat, with nothing showing underneath. The timeline shows only times, and a day when it is a different one from the day the ticket opened, so it takes less room. Its buttons are a little bigger to tap.

For the team (UI audit, round 1 fixes):

- The question header is two rows (`job-saved`). On a wide screen it leaves room on the right for the fold arrow, which used to sit on top of "Saves as you go" and cut it off at 1440.
- The legend strip is `md:sticky md:-bottom-6`, which cancels the column's own bottom padding. It used to float 24px above the bottom with message text showing beneath it.
- Timeline steps show `hh:mm`; a step on a different day from the first one shows the day as well. The spoken name of each button still has the full day. Each button is at least 28px tall on every screen size (it was 21px on a wide screen).
- The "User" swatch in the legend is bubble-shaped, so it no longer looks like a tick box.
- Measured on the page: at 1440 the band went from 165px to 150px; at 1024 from 207px to 198px, where the timeline still wraps to two lines.
- Not changed, for the next round: where Previous and Next live, the three ways to reach the next case, and the phone layout.

## v0.5.5 (not released)

Slack note: The part at the top of each ticket is much shorter, so there is more room to read the messages. The colours of the messages are now shown in a strip under the chat. The lines between the three parts are thinner, the scrollbars are lighter, and the arrows that hide the case list and the questions now sit in a small header at the top of each part instead of on the line between them.

For the team:

- The ticket band is one tight block: Previous and Next as small arrows with the ticket number, then Find as an icon and the id chip, then the title, then the flags and case details on one wrapping line, then the timeline on one line. It uses 12px text with the 16px title only. Hover text names every icon.
- The legend of message colours moved out of the band to a strip pinned under the chat (`ticket-legend`).
- The fold arrows (`PaneFoldButton`) are 28px and sit in the top corner inside their own part, clear of the divider and scrollbar. The case list has a "Cases" header strip for its arrow.
- In the Noora look the dividers are 1px (4px and blue when hovered or dragged) and every scrollbar is thin with no track.
- Not changed, for the next round: where Previous and Next live, and the three ways to reach the next case.

## v0.5.4 (not released)

Slack note: Round 1 of the page check. Questions you have not answered yet are easier to read, the Question and Saves as you go line no longer wraps awkwardly on a small window, the ticket id no longer gets cut off, and the button inside a question now says Next question and is quieter.

For the team:

- Folded question rows not yet answered use `#6B655C` instead of `#8A857C` (the old grey was 3.5:1 on the page colour, below the 4.5:1 minimum).
- The "Question n of N" and status line wraps as two clean lines instead of breaking inside a phrase. The top row of the ticket band wraps, so the id chip is never clipped under the fold button on a narrow window.
- The button inside an open question is `Next question`, drawn like the review's Next case button rather than a filled blue one.

## v0.5.3 (released)

Slack note: The walkthrough for a ticket job is updated to match the page. It now shows the list of cases, the ticket, the summary, the questions, how answers save as you go, and how to move to the next case. The welcome window shows a picture of the real page in Noora's colours. There is no Submit step any more. Open it again with How this works.

For the team:

- A ticket job whose answers save as they are picked has its own walkthrough (`buildTicketTour` in `src/lib/onboarding/tours/labellingJob.ts`). Other jobs keep the old one.
- The welcome window for a ticket job draws a small picture of the page (case list, chat, questions) in the brand colours (`TicketIntroArt`), instead of the generic example.
- The summary and profile card starts open again (v0.5.2 started it folded). The arrow still folds it, and the choice is kept in the browser. The tour has no separate reason step: reasons are mentioned in the questions step.
- New targets for the tour: `case-list` (the list of cases), `job-summary` (the summary and profile card, folded or open) and `job-saved` (the question count and save status line).

## v0.5.2 (not released)

Slack note: The list of cases now has a funnel button beside the search box for choosing a health condition. Each case shows what the user asked as its title, with the condition in small grey under it. The summary and profile box has an arrow that folds it to one line, which gives the questions more room.

For the team:

- Case list rows: the summary line is the title (one line) and the condition is the small grey line under it. There is no ticket id on a row.
- The Condition filter is a funnel button next to the search box. It opens a short list with a tick on the chosen condition, and a dot on the button says a condition is picked.
- The summary and profile card has an arrow that folds it to one line; the choice is kept in this browser (it starts open from v0.5.3).
- The header row of a ticket job is slimmer, and both Next case buttons (header and the review after the last question) are now quiet outlined buttons, not filled blue. The case list, band and summary card share one white ground.
- Audit fixes: all 11px and 10px text on the ticket view is now 12px; three accessibility errors found by axe are fixed (the facts list in the band, the labelled-values list in the debug box, and the section labels in the question list).

## v0.5.1 (not released)

Slack note: The list of cases on the left now shows each case's number, the health condition in plain words as its title, a short ticket id, and one line from the summary underneath. Narrow it with All, Unfinished, Finished or the Condition list, and type a number in the search box to jump to that case.

For the team:

- The list of cases on the left shows the case number in front of each row. A row is titled with the first line of the English summary of the query (the user's first message when there is no summary) and carries the health condition in plain words under it (for example Hypertension rather than ncd_htn; the names are in `src/lib/conditionAreas.ts`). A Condition dropdown filters by it, and typing a number in the search box jumps to that case. "Show unfinished only" is now All / Unfinished / Finished tabs with counts and a "N of M done" line with a thin progress bar. A case's state is a thin vertical bar on its left edge (empty, half amber, solid green) instead of an icon.
- Row titles are one line: the condition in plain words, with the first eight characters of the ticket id beside it and the summary line truncated to one line below. Long summary titles made the list hard to scan.

## v0.5.0 (not released)

Slack note: The questions on the right are now one list. Tap an answer and it saves straight away, tap it again to clear it. There is no Submit button any more: after the last question, check the review and use Next case.

For the team:

- On ticket jobs the questions are one step list (`QuestionSteps`) with the open question expanded in place and the answered ones folded with their answer beside them. It replaces the number strip and the stack of cards.
- Each pick saves on its own about half a second later, including a case that is only part answered. A failed save says "Not saved. Try again", keeps the answers in this browser, and never blocks moving to another case.
- An answer whose reason is required is saved at once; the case stays In progress until the reason is written. The backend does not check reasons, so a case can read as complete on the server while its reason is still empty.
- "Submit & Next" and "Mark as complete" are replaced by Next case on ticket jobs. Other jobs are unchanged.
- The save status at the top has an icon that changes with it: a cloud when idle, a spinning ring while saving, a green tick once saved, a warning when it failed.
- After the last question is reached there is a Review and move on block (it is not shown before that; a case that was already complete when opened shows a green Submitted and saved block instead, and every answer can still be changed; the review has a blue edge): it lists any question not answered as a link back to it, warns but never blocks, and holds the Next case button (on the last case it says so instead). The two preference questions between responses are one neutral blue, since neither answer is better or worse.
- An answer whose rubric row has no colour is coloured by position: first pink, middle amber, last green; a yes or no by what it says. Colours set on the rubric always win.
- Not in this release: the "I am unsure about this case" box (needs a small backend field). A question the table in `src/lib/questionSteps.ts` does not name has no group heading.

## v0.4.2 (not released)

Slack note: The small ! and ? marks beside a message's time are gone. The Emergency, Escalated and Probed flags stay in the band at the top of the ticket.

For the team:

- Removed the faded `!` (emergency tag) and `?` (probe question) marks from message bubbles. The band's flag chips and the timeline are unchanged, and tags under each message are unchanged.

## v0.4.1 (released 2 December 2026)

Slack note: Every tag on a message now shows, including the ones the pipeline adds (the robot icon). Choosing which tags a rater sees is planned as an option when a job is created.

For the team:

- Rubric tickets no longer hide tags that start with "ai-". The hiding rule is removed, not switched off, so the job-creation option will need to add it back as a choice.

## v0.4.0 (released 2 December 2026)

Slack note: A ticket now has a band at the top that stays on screen while the chat scrolls. It holds Previous and Next (with the arrow keys), the ticket number, a Find button, the ticket ID (click to copy), flags for Emergency, Escalated and Probed, the case details, the timeline and a key to the message colours. The chat below sits on a quieter ground, with the user on the left and the nurse and automated messages on the right. Answers you have typed but not saved are now kept in your browser, and closing the tab or leaving the page asks first.

For the team:

- The band stays at the top on a computer and scrolls with the page on a phone. It is titled by what the user first wrote, and the ticket ID chip copies the whole ID with a "Ticket ID copied" note.
- Flags show only what happened: Emergency (any message carries the emergency tag), Escalated with its time, and Probed (the nurse asked a question). Hovering one says what it means.
- Case details gain State and sit with small icons. The timeline is flat, with arrows between the steps, and still jumps to the message.
- Find is a button in the top row. It opens in place, with the count and up and down arrows; `f` opens it, Escape clears and then closes it. Matches are highlighted in the chat as before.
- Messages: the user, the nurse and automated messages are the same width. A faded `!` marks an emergency message on the user's side and a faded `?` a question from the nurse. Tags are plain text with a robot (added by the system) or a stethoscope (added by a person). The "Marked as emergency" pill is gone; the escalation line in the chat now reads "Escalated to a Medical Officer" with its time.
- Previous, Next and the ticket count move from the page header into the band for a rater. The reviewer's own view keeps the header ones.
- Typed answers that are not saved are kept in this browser per job, put back when the job opens again, and forgotten once saved. Closing the tab or following a link in the app asks first.
- Not in this version: folding both side panes with one key (`f` is Find, so `[` and `]` still fold them), the job-creation tag choices, the summary and profile card above the questions, and the walkthrough update.

## v0.3.1 (not released)

Slack note: The Show and Hide buttons for earlier and later messages now sit on the "Ticket opened" and "Ticket closed" marks. When a group is open, one more Hide button at its far end puts it away without scrolling back. Long automated messages still open and close one at a time with Read more.

For the team:

- Show or Hide N earlier messages is on the Ticket opened mark, and Show or Hide N later messages is on the Ticket closed mark. A mark with nothing folded behind it has no button.
- An opened group also gets a dashed Hide bar at its far end (above for earlier, below for later). It folds the group and brings the mark back into view.
- Find in chat and the jump links still open the right group by themselves. Moving to another ticket folds both groups again, unless you arrived at a message inside one.
- User and nurse messages never fold; only long automated ones do.

## v0.3.0 (not released)

Slack note: On a ticket you can now fold the list of cases and the questions away with the round arrows on their edges, so the chat has the whole page. Press `[` for the list and `]` for the questions. The list can also be dragged wider or narrower. Your choices are remembered on this browser.

For the team:

- Two arrows, one on the edge of the case list and one on the edge of the questions. The chat is never folded, so there is always something to read. Folded panes leave a slim strip with the arrow to bring them back.
- The questions stay drawn while folded, so nothing typed is lost. If Submit finds a question still to answer, the questions open again.
- The case list width is a share of the page (14% to 40%, starting at 22%), remembered for every job. The chat and questions divider was already draggable and is unchanged.
- The old « button in the case list's search row is replaced by the left arrow. `/` still opens a folded list to search.
- Only ticket jobs get this. Other jobs and the reviewer's own view look as they did.
- Not in this version: a separate focus key and the folds for earlier and later messages (v0.3.1).

## v0.2.3 (not released)

Slack note: Find in chat now opens a long automated message when the word you typed is inside the part that was folded away, so each "n of N" step takes you to a word you can see.

For the team:

- Cause: find counted words in the folded part of a long automated message (past three lines, or the original language underneath) but that text was not drawn, so the step had nowhere to go and the view stayed put. The next step then looked like a repeat of the last.
- A message holding the typed words is now never folded while the search is on, and its Read more button is hidden meanwhile. Clearing the search folds it again.
- Not yet checked: a count that moved from 5 to 6 in the recording. Needs the same ticket to reproduce.

## v0.2.2 (not released)

Slack note: No change for raters. This fixes a build problem that stopped v0.2.1 from reaching the test page.

For the team:

- The colours of the marked words in find in chat are now added from code, because the build stopped on the `::highlight` rule in `globals.css`.

## v0.2.1 (not released)

Slack note: Find in chat is easier to use. The box stays at the top of the chat while you scroll. It now marks the words themselves and counts every time a word appears, so the arrows (or Enter) take you through each one, even when a single message has it twice. The lit-up flash on a message is now a clean outline that follows the edge of the bubble.

For the team:

- The find bar is pinned to the top of the chat. Matches are marked in the text (orange, with the current one stronger) and each appearance is its own stop, counted over the text that is drawn (the translation and the original, or the original alone when the translation is off).
- Finding or pressing j or k no longer writes anything into the address. Only a click on a timeline step does, as in v0.1.0. The `#t=` message links from v0.2.0 are gone.
- The flash is a ring on the bubble itself, so it follows rounded edges, and it holds for a moment before it fades. A steady ring is used for readers who ask for less motion.
- Left and right arrows change the case on ticket jobs, as up and down do. On a Mac, Cmd with the left arrow is the browser's Back, and it is left alone.

## v0.2.0 (not released)

Slack note: You can now find words in a ticket's chat and move around it from the keyboard. Type in the new "Find in chat" box (or press f) to see how many messages match and step between them with Enter. Press j for the next message and k for the previous one. The left and right arrow keys now change the case, like the up and down ones.

For the team:

- Find in chat: needs two letters, reads the original text and the English translation, centres each match and lights it, opens a folded run when the match is in it, and leaves the cursor in the box. Enter and the arrow buttons step on, Shift+Enter steps back, Escape clears.
- `j` and `k` move through every message in time order, starting from the "Ticket opened" mark. `f` goes to the find box. None of them act while typing in a box or with Cmd, Ctrl or Alt held.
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
