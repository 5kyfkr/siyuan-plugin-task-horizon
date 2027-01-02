[简体中文](README.zh-CN.md)

# Task Horizon

Task Horizon is a task workspace for [SiYuan](https://github.com/siyuan-note/siyuan). Collect tasks from your documents and work with them in checklist, table, timeline, Kanban, board sets, calendar, and whiteboard views. A homepage brings together project progress, recent completions, and focus statistics.

The same plugin includes English and Simplified Chinese. Existing installations keep their settings, task data, and activation state.

## What's new in 3.9.4

**Document tabs**

- Create a document with tasks in the current document group or add the first task to an existing document. The tasks and document tab now appear automatically, without refreshing or switching tabs.
- Deleting a document removes its tab immediately. If you delete only the last task, your settings for empty documents determine whether the tab stays visible.
- Document tabs now reflect changes to names, aliases, and icons as you make them. The **Document** column in table view and open task details also show the updated name or alias.

**Notifications**

- Toasts now sit closer to the right edge of Task Horizon and follow the panel as you move or resize it in the Dock, split view, or a floating window.

<details>
<summary>Previous releases</summary>

## What's new in 3.9.3

**Recurring tasks and calendar**

- Completing a recurring task from checklist, Kanban, or another task view now completes the linked calendar schedules for that occurrence. Undo restores those schedules, and the main calendar, side calendar, and recurring schedule cards stay in sync.
- Fixed linked schedule completion selecting the wrong occurrence or affecting a later or overlapping schedule.
- Recurring tasks without a due date now receive their first planned date automatically. Clearing a recurring task's due date is blocked until recurrence is turned off.

**Kanban and board sets**

- Fixed boards that show a pinned group also including unpinned tasks in that group.
- Fixed collapsed Kanban and combination board groups and columns failing to resume deferred cards after reopening. Collapse all and expand all now apply consistently to combination boards.

**Polish**

- Improved toast layout and wrapping for long messages on narrow screens.

## What's new in 3.9.1

**Task templates**

- Added **Add subtasks from template** to the task details More menu. Choose a template, preview and select branches, replace the topic, or switch templates. For a single-root template, the current task becomes the parent; multi-root templates keep their groups and hierarchy.
- New subtasks appear under the current task, and its subtasks section refreshes and expands automatically. If adding is interrupted, the remaining tasks can be resumed. The compact template menu matches the Copy submenu and works on desktop and mobile.

**Task dates**

- When a parent task rolls up dates from subtasks, its dates now appear gray in checklist, table, timeline, Kanban, whiteboard, and task details. Manual dates keep their normal color, and schedules or reminders shown beside rolled-up dates keep their regular color.

**Timeline**

- Refined row spacing and vertical alignment across font sizes and smaller row heights so the left task rows stay aligned with Gantt bars and their contents remain fully visible.

## What's new in 3.9.0

**Timeline**

- Added drag-and-drop from the timeline's left task table. Drag a task to a date in the floating mini calendar or to the calendar side dock to schedule its date or time, using the same drag behavior as the table view.
- Fixed small gaps between expanded parent checkboxes and hierarchy guides in table and timeline rows.

**Board sets**

- Added optional task-tree deduplication with display priority for sub-boards. When multiple sub-boards match the same task tree, only the highest-priority board displays it. Priority can follow sub-board order or use a custom order, while full parent trees and shared branches remain supported.
- Improved progressive loading so a board set does not briefly show empty columns before task batches arrive.
- Improved scrolling in the board set manager on small screens.

## What's new in 3.8.9

**Task templates**

- Added **Add as task template** to the task details More menu. It opens the template manager with the selected task and its subtasks prefilled for review and saving as a reusable template.

**Task details**

- Grouped AI actions under an AI submenu to keep the More menu compact.

**Document focus statistics**

- Fixed focus duration from tasks in embedded blocks missing from the containing document's title marker. Embedded tasks are now read from the document body and combined with the host document duration.

## What's new in 3.8.7

**Calendar**

- Fixed task completion in `+N` popovers across day, week, all-day, month, calendar sidebar, and mobile Dock views. Checking a recurring or standard task now completes the selected card, updates its checkbox, and supports undo.
- Direct taps on checkboxes in calendar cards and `+N` popovers are now handled reliably.
- Fixed calendar date pickers, schedule editors, and `+N` popovers remaining on screen after the Android system Back gesture. Back now closes the active calendar layer before passing navigation back to SiYuan.

## What's new in 3.8.6

**Document deletion protection**

- Added **Protect tasks before deleting documents**, enabled by default. After you confirm SiYuan's native delete prompt, Task Horizon checks the document and its subdocuments for all tasks, including completed ones. You can move them to a selected document before deletion or delete without keeping them.
- The destination defaults to a valid inbox, then your last selected document. You can choose another document in the prompt.

**Task dates**

- When a parent task's dates are rolled up from subtasks, trying to edit them now explains that you need to switch to **Manual** mode.

**Settings**

- The note about creating a completed-task heading appears only when heading-based archiving is selected.

## What's new in 3.8.5

**Task details**

- Added a subtask reorder mode next to **Show or hide completed subtasks**. Drag the icon-only handle to reorder sibling subtasks at any depth, including nested subtasks. The new order is saved to the note.
- Reorder mode temporarily shows completed subtasks and restores their previous visibility when you leave it.
- Added desktop and touch dragging with an immediate translucent preview and drop indicator. The task-details drawer stays fixed while dragging, and context menus and tooltips stay out of the way.

**Polish and fixes**

- Drag previews now follow the task checkbox shape, checked state, and alignment used by the real task.
- Refined reorder-mode controls and hover, focus, and touch feedback.
- Improved calendar side-dock expand and collapse animation in list-style views so its contents keep a stable layout during the transition.

## What's new in 3.8.4

**Whiteboard**

- Added per-board canvas background colors for documents, document groups, and tab groups. Five presets are available, and the selected color is preserved in PNG exports.
- Improved the depth and shadow treatment for whiteboard cards, including nested, frozen, and selected cards.

**Checklist, table, and timeline**

- Refined task hierarchy guides and collapse controls so parent indicators stay visible and branch lines remain clear across nested rows.

**Calendar**

- Reworked visible month loading with cached ranges, indexed week data, incremental row updates, and scroll anchor preservation for faster navigation.
- Reduced duplicate calendar reads and unnecessary rerenders across the list, side calendar, week view, and all-day area while keeping scroll position stable.
- Fixed recurring task checkboxes in calendar recurring views so each click updates the intended occurrence and refreshes its completion state correctly.

**Task synchronization**

- Improved recurring completion history and parent date rollups during asynchronous refreshes and temporary read-only snapshots.

## What's new in 3.8.3

**Document heading groups**

- Added **Show heading groups without tasks** right below **Always show heading groups that contain tasks**. When enabled while grouping by document, original headings with no tasks at the current task heading level are shown too. On the heading Kanban they appear as empty columns where tasks can be created or dropped. The two switches are independent.
- Fixed the single-document heading Kanban creating columns for headings that have no tasks when grouping by document. It now shows only headings with tasks, or empty headings kept by the setting above.
- Fixed heading Kanban column order becoming inconsistent with the document after switching the task heading level or while the raw heading cache was not ready. Columns now follow the order of headings in the document, matching the checklist and table views.

**Board sets**

- Fixed sub-boards whose task scope is Document groups, Tab group, or All documents still including archived documents. These scopes now follow the current archive state; documents explicitly chosen under Selected documents remain included.

**Task details**

- Improved long secondary headings at the top of Task details: the heading stays on one line with an ellipsis and reveals its full text on hover. The **Go** button stays to the right of the document name instead of being pushed onto another line when the heading wraps.

## What's new in 3.8.2

**Calendar**

- When resizing a timed schedule card from its top or bottom edge in the main calendar or side calendar, the left time axis now shows the snapped target time in real time. The label clears when you release the card.

**Shortcut sidebar**

- On desktop, the shortcut sidebar now uses the same background as the plugin top bar, tying the two areas together.

## What's new in 3.8.1

**Desktop floating layer**

- Added **Open the task manager in a floating layer on desktop** under **Settings → View → SiYuan entry**. Off by default: when enabled, opening Task Horizon from the desktop top bar, document top bar, shortcut, or AI shows it in a floating layer over the SiYuan window instead of opening a tab. Dock and mobile are unchanged.
- Closing the settings page after enabling the option reloads SiYuan. The floating layer also keeps its state in sync across view rerenders, Dock handoffs, and background refreshes, and no longer sits behind the document top bar.

## What's new in 3.8.0

**Checklist, table, and Kanban**

- Choose **By heading** on **All tabs** or within a tab group to combine tasks under matching headings (H2 by default). See every **Work** task from 30 daily notes in one group without moving a single task.
- Kanban can merge matching headings into one column while keeping the source document on each card. Shortcuts can save this grouping, too.

**Performance across views**

- We reworked how views read, write, and load tasks through multiple rounds of stress testing with **10 years of simulated data: 520 documents and 15,600 tasks**. Switching views now reuses verified data and reloads changed documents as needed.
- On mobile, available snapshots open as read-only previews. You can start editing as soon as the data is verified.
- Kanban and board sets load visible cards first and append new cards as you scroll. Whiteboards load faster when the task pool is collapsed.

**Calendar**

- Calendar now loads the visible date range while keeping overdue and multi-day tasks in view. In a desktop simulation with 15,600 tasks, the first build of a four-week list including today dropped from **9.94 seconds to 85 ms** (in-memory data, excluding database reads and screen painting).
- Fixed incorrect completion states when checking or unchecking all-day schedules linked to recurring tasks. The calendar sidebar and popovers now update together.

**Tasks and multiple windows**

- Moving tasks is faster, especially when dragging a task under another to make it a subtask.
- Always-visible labels update across windows with less flicker. Delayed refreshes no longer bring back cleared values.
- Recurring task history syncs with the original document. Task Horizon no longer keeps a separate log or replays past changes after sync.

**Task summary and AI**

- Task summaries, scheduled reports, and cross-group AI queries can now reach beyond the current view to all configured documents, including archived tabs and completed tasks. Exclusions still apply.

## What's new in 3.7.9

**Task summary**

- Redesigned the task summary window with a filter sidebar, a formatted reading view, and a Markdown tab. You can maximize or restore it, narrow screens move the filters into a drawer, and the footer shows the task count, generation time, or edited state.
- Date ranges now use the shared calendar picker: choose a preset, drag to select a range, or filter custom date fields the same way, with an option to include unset values.
- Added a **Work report** grouping with Completion, Planned, and Overdue sections. It works with any date range, including this month, last month, and custom periods.
- Summary filters now sync with your plugin settings, and existing local filters migrate automatically. Regenerating after editing Markdown asks for confirmation; edited content can still be copied or exported.

**Board sets**

- Fixed the frozen board page losing its vertical-lane background color when switching between the Dock and a tab.

**Calendar**

- The floating mini calendar shown while dragging a task now follows the current Dock or tab host, keeping the correct desktop or mobile layout and size.

## What's new in 3.7.8

**Board sets**

- Opening the homepage from the board sets view now keeps the board-set selector in the top-left corner, so you can switch board sets without leaving the homepage. The document-group, rule, and grouping selectors no longer replace it.
- The narrow-screen homepage top bar now uses the same layout as the board sets view.

**Kanban and whiteboard**

- Improved the alignment of card and subtask titles with checkboxes and action buttons across font sizes, rounded checkboxes, and compact mode. Compact cards no longer add extra space below a trailing remark.
- Cards no longer show an empty metadata line when the start date field is enabled but has no date.

## What's new in 3.7.7

**Recurring tasks**

- The next occurrence keeps the latest priority, notes, and custom field values. If you clear a note, it stays blank.
- Open statuses such as **In progress** carry over even when you finish early or check off the task directly in a SiYuan document.

**Task details**

- **Hide completed subtasks** now also hides subtasks marked **Abandoned** at every level.

**Calendar**

- Dragging a task onto the calendar now preserves its document link. With **Schedules follow document colors** enabled, both the drag preview and the new event show the document color immediately.

## What's new in 3.7.6

**Document groups and tabs**

- **Always show** is on by default for documents you add manually. Their tabs stay visible before you add the first task and after you finish the last one. Turn it off to let task status determine tab visibility without removing the document from the group.
- Expand a parent document or notebook in group settings to turn on **Always show** for individual documents collected automatically. Parent and child tabs have independent settings. You can also right-click a tab to change this setting.
- Click **+** on the tab bar or right-click and choose **Add document tabs** to add several documents at once. The tab bar now updates as soon as you remove a document.
- The **New task** dialog now lists empty documents you added manually or set to **Always show**. You can also click **New task** directly on an empty document tab in table, checklist, timeline, and Kanban views.

**Table and timeline**

- The H2 column now shows block reference labels and matches the formatting of group headings. The heading picker scrolls and opens at the current heading.

**Board sets**

- Switching to the board sets view no longer opens plugin settings if you haven’t created a board set or added any boards yet.

## What's new in 3.7.5

**Custom date columns**

- Right-click a table header and choose **Add date column** to track milestones, review dates, and other key dates independently of the task’s start date, due date, reminders, and recurrence.
- Pick a date when creating a task, in task details, or from the Quickbar in your notes. You can also set or clear dates in bulk. Checklists and cards omit the year for dates in the current year.
- Search, filter, and sort tasks by date. Filter daily and weekly reports by date range. Excel exports keep dates ready for sorting and calculations.

**Mobile · Kanban and board sets**

- Column headings and tabs appear first, followed by cards in batches. You can switch columns while cards load and stay on the tab you selected.

## What's new in 3.7.4

**Mobile · Kanban and board sets**

- Swiping between columns is smoother, especially with vertical lanes.
- Fixed an issue where a second swipe could be ignored if the previous column was still snapping into place.
- More tasks load sooner as you scroll toward the bottom of a column, without needing an extra swipe.

## What's new in 3.7.3

**Document tree and shortcuts**

- Right-click a document in the tree to add it to the **Other blocks** tab. Select multiple documents to add them to a group of your choice.
- Shortcuts can now open a document group’s **Other blocks** tab directly.

**Recurring tasks**

- When several occurrences are overdue, use **Skip ahead** to move to the first date after today without marking the missed occurrences complete. You can undo the jump.
- Task details now show focus time for the current occurrence and the total across all occurrences. Completion records show the scheduled date, or progress for tasks with a fixed number of occurrences.
- Deleting the record linked to a checkmark in your notes clears that checkmark and keeps the current schedule.
- Moving the due date back resumes the series from that date. Occurrences completed early stay in your history and no longer cause dates to be skipped.
- Fixed missing recurrence settings in Quickbar after a reload and stale previews after rapid date changes.
- With a compatible version of Dock Tomato, reminders that follow a task use its current schedule and recognize custom completion markers.

**Calendar**

- Fixed **Do not sync completed schedules** when uploading calendar events. For recurring schedules, only completed occurrences are excluded.
- Fixed missing all-day items from other document groups after rescheduling a recurring task. The edit and delete dialogs for recurring schedules now stay on top.

**Task creation**

- Tasks created as completed now record their completion time and trigger rewards when points integration is enabled.

## What's new in 3.7.2

**Task filters**

- Filters with multiple conditions run faster across views, including rules that mix AND and OR.

**Board sets**

- Columns that share the same documents and completion settings now check task and parent completion only once per refresh. Each column keeps its own filters and sort order.

**Switching document groups**

- Switching groups stops the previous group from requesting more batches or loading additional fields.
- Fixed an issue where switching back to a group could show only some tasks or none at all. Interrupted reads now leave the last complete result intact.

## What's new in 3.7.1

**Calendar · DingTalk CalDAV**

- For DingTalk, enter `https://calendar.dingtalk.com/dav/users` as the **CalDAV server URL**, click **Discover calendars**, and select the target calendar.
- Use **Check for missed deletions** to review each event by title and time before deleting it from DingTalk.
- Fix HTTP 400 errors when creating events and edits that failed to appear in DingTalk. **DingTalk compatibility mode** is on by default and recreates personal, non-recurring events to apply edits. Details added only in DingTalk may be lost.
- Incremental uploads skip unchanged events. If DingTalk temporarily cannot find an event marked for deletion, Task Horizon retries once in the background after 75 seconds.

## What's new in 3.7.0

**Recurring tasks**

- With **Keep recurring tasks checked in notes after completion** on, the checkbox clears immediately if the next occurrence is due today or overdue. You can catch up one occurrence at a time.
- Turning the setting off clears held checkmarks as tasks load and preserves completion history.

**Calendar**

- Fix **Hide scheduled tasks in the all-day area** sometimes leaving a task visible after you add or move a schedule. Removing the last schedule brings the task back.

**Kanban and board sets**

- Large boards load visible columns first. Switching document groups no longer carries over the previous group's scroll position.

**Loading and sync**

- Reduce repeated reads and writes when opening the workspace, switching document groups, and editing fields in the Quickbar.
- Quickbar edits to Pomodoro counts now use the attribute names you configured.
- After you check or uncheck a task in a note, the task view reflects the change when you switch back.

## What's new in 3.6.9

**Calendar**

- Search for completed tasks when linking a schedule or a focus record, including from the calendar dock. Search stays focused while results load.

**Quickbar**

- Fix always-visible task labels being hidden in documents.

## What's new in 3.6.8

**Quick add**

- Use the arrow next to the target document to create tasks under a heading in that document (H2 by default).

**Task details**

- Refresh repeat rules and upcoming dates in the date panel as task details load, and let long previews wrap.

**Daily notes**

- Fix moving tasks and other list items into today’s note, including newly created notes. Preserve single-item lists when the item is already in place.

## What's new in 3.6.7

**Calendar**

- Fix task drops being rejected when the calendar sidebar redraws the drag preview.

**Quickbar**

- Restore always-visible task labels after reloading SiYuan or the plugin.

## What's new in 3.6.6

**Calendar**
- New setting: **Show checkboxes on standalone schedules** (off by default). Enable it in Calendar settings to mark one-off schedules as complete or incomplete without linking them to a task or block.

**Switch document**
- The search icon now sits next to the document group dropdown and still searches across groups.

**Quickbar**
- In read-only documents, always-visible labels now sit directly after the task text and reposition when you lock or unlock the document.

## What's new in 3.6.5

**Task history**
- Select a task history entry to open its task details. Close the details to return to the same place in the history list.

## What's new in 3.6.4

**Task history**
- Open **Task history** from the workspace menu to see the latest 100 entries, grouped by day. Review status changes, moves, deletions, and restores, and jump to the original task when it’s still available.

**Switch document**
- Search by document name, alias, path, or ID across all document groups, or browse a single group. The full picker includes empty documents and documents with only completed tasks; the quick list shows documents in the current group with unfinished tasks.

**Write reliability**
- When a task edit fails to save, restore the affected fields without overwriting newer edits. A failed metadata read no longer causes an overwrite.

## What's new in 3.6.3

**Board sets**

- Each board set now remembers its own **Show completed tasks** setting.

**Kanban, board-set and whiteboard cards**

- Simplify card styling and move the subtask count and expand control next to the title. Cards retain progress when completed subtasks are hidden. If all subtasks are hidden, the expanded card shows a message.

**Calendar list**

- Use the same subtask controls and hidden-subtask message on list cards.

**Table and checklist settings**

- Give table columns their own settings page and group compact-mode, hierarchy-line, and field options under **Checklist**.

## What's new in 3.6.2

**Calendar**

- Set the **Completion mode for new linked schedules** in Calendar settings. Choose **Link with task** (the default) or **Complete independently** to check off a schedule on its own.
- Fix creating a linked schedule by dragging a planned check-in to a time slot on the same day. When completion is linked, checking off the schedule updates that day's check-in.
- Fix occasional schedule loss when adding a schedule and stale calendar scripts after a plugin reload.

**Settings**

- Fix occasional settings loss when a reload fails to read the settings file.

**Task details**

- Fix Ctrl+A and Cmd+A in task and subtask title editors.

## What's new in 3.6.1

**Remote kernel**
- Fix unresponsive view switching, menus, filters, search, task checkboxes, and table editing in remote kernel tabs.

**Task creation**
- Refresh the document picker with shortcuts to today's daily note and the last selection, recent documents, document groups, and the current save location.
- Improve keyboard navigation and focus restoration; use a bottom sheet on mobile.

**Settings**
- Fix document-group sync reloads overwriting local settings changes that are still waiting to be saved.

**Calendar**
- Fix the calendar sidebar toggle direction, section-chevron state, and navigation width when sections collapse.

**Document pickers**
- Show document icons when creating tasks, searching documents, configuring document groups and document weights, or changing a task's document.
- Fix document-tree disclosure arrows, checkboxes, and indentation under theme overrides.

## What's new in 3.6.0

**Board sets**
- Add Whiteboard order mode. Linked tasks follow whiteboard link order; tasks outside the whiteboard can remain visible under existing filters and sorting, with a setting to toggle them.
- Optionally hide sub-boards with no matching tasks and improve Whiteboard order display in board-set views.
- Fix pinned tasks being grouped and ordered incorrectly in custom board columns.

**Kanban and board-set cards**
- Fix the duplicate start date shown after setting a card's start date.

**Remote kernels**
- Fix a plugin loading failure.

**Calendar**
- Fix sidebar schedule-resize previews falling out of alignment with the time grid. Saved times now match the final preview.

## What's new in 3.5.9

- **Recurring tasks and reminders**
  - With an updated Dock Tomato, change a recurring task’s due date from a reminder that follows the task. Choose **This occurrence only** or **This and future occurrences**.
  - Improve cross-device sync for recurring completions, undos, and rescheduling in unencrypted notebooks. Clear deleted reminders on other devices.
  - Use the local date for completion-based repeats and fix skipping an occurrence. Lunar repeats on day 30 use the last day of shorter months. Yearly repeats set in a leap month use the regular month when there is no matching leap month that year.
- **Board sets**
  - Drop a task onto a card in another sub-board to make it a subtask. Filters still determine which sub-boards show it.
  - Refresh the board-set dropdown and its current label after syncing.
- **Calendar** keeps the other dates in weekly and monthly rules when rescheduling this and future occurrences.
- **Completion dates** now follow your local time zone in the completed-today filter, completed-task groups, and homepage statistics.
- **Mobile** fixes duplicate Task Horizon entries in the top-bar drawer.
- **Quickbar** waits for date edits to finish saving.
- **Check-in rewards** now work when you check a task’s checkbox directly in a document.

## What's new in 3.5.8

- **Calendar:** optionally show Pomodoro records in list view (off by default), subject to the calendar master switch and record-type filters. Improve inline schedule time editing.
- **Task colors:** right-click a task to choose a background color or restore the default. Colors appear in the table, checklist, Kanban, whiteboard, and calendar list. In tables, task colors override document row colors, which can be turned off in Appearance settings.
- **Focus and estimates:** see the percentage of estimated time or Pomodoros used. Linked, non-recurring schedules with specific times automatically fill and update a task’s duration estimate without overwriting manual estimates. The estimate editor shows where the value came from.

## What's new in 3.5.7

- **Homepage:** the home button becomes a back button while the homepage is open.
- **Semantic date recognition:** add relative reminders with minute, hour, and day units (including abbreviations), plus English date, time, and recurrence expressions when the interface language is English.
- **Board sets:** by-document child boards inherit heading groups for document groups, all documents, and tab groups. Headings can be collapsed and used to create tasks; documents without headings stay flat. Canceling a child-board editor returns to board-set management and discards unsaved changes.
- **Calendar:** enter schedule start and end times directly; changing the start time preserves the schedule duration. Fix CalDAV uploads.
- **Excel export:** fix export failures.

## What's new in 3.5.6

- **Calendar**
  - In **Settings → Time → Schedule & display**, choose **Automatic** or **Manual** for official holiday data. In Manual mode, **Update holidays for this year and next** fetches official holidays and makeup workdays without changing personal holidays.
  - Automatic mode downloads only missing years as needed. Saved official holiday data syncs through SiYuan and remains available offline.
- **Summaries and reports:** summaries, daily reports, and weekly reports keep subtasks under their parents. At each level, completed tasks are sorted by completion time and planned tasks by title. If a parent is outside the current group, the subtask shows a **Parent task** label.

## What's new in 3.5.5

- **Homepage and procrastination scores**
  - Upgrade the score to account for delay duration, overdue share, repeated rescheduling, and tasks added versus completed. Tabs, project progress, and the completion summary share the same scoring, with breakdowns available on hover.
  - The completion summary adds today's planned count and an **Action status** quadrant showing progress and backlog for the current scope and individual projects.
  - Risk alerts switch between **Overdue / soon** and **Dragging**. Right-click a task to change its date, complete it, or cancel it.
  - Completion trends add an **Added** comparison line. Trends and heatmaps have separate, remembered day, month, and calendar-year filters; trends switch between daily and monthly totals to match the range.
  - In **Settings → Rules → Procrastination score**, choose a 7 / 14 / 30-day statistics window and a grace period for tasks without due dates, or exclude those tasks.
  - Improve focus statistics, summary, and chart layouts in the Dock and narrow windows. Changing a range refreshes only its chart.
- **Board sets:** add multi-select mode for bulk actions.
- **Mobile:** fix the date picker closing immediately after opening when quickly creating a task on Android.

## What's new in 3.5.4

- **Task creation:** fix navigation to the task's document immediately after creation.
- **Task details and reminders:** due date edits in task details now update reminders that follow the task's due date right away.

## What's new in 3.5.3

- **Reminders:** reminders that follow a task's due date now update as soon as the date changes.
- **Task snapshots:** fix pinned status reverting during a snapshot refresh when the pin attribute is missing.
- **Scheduled AI tasks:** the startup check waits at least one minute, then waits for SiYuan sync to finish before checking schedules.
- **Task linking:** schedule and timer task pickers show the newest tasks first and mark completed tasks.

## What's new in 3.5.2

- **Dock Tomato integration**
  - With Dock Tomato 2.4.3, use the timer menu to find and link a task by task or document name. You can also drag a single task onto the status bar timer to link it or replace the current link.
  - Changing the linked task during a session updates task focus highlighting and the live timer record on the calendar immediately.
- **Search** closes the full search workspace when you click outside. The compact search bar stays open.
- **Calendar** uses consistent spacing between the timer rail and both schedule cards and new schedule previews.

## What's new in 3.5.1

- **Calendar and sidebar:** all-day collapse states now sync through plugin settings, with separate values for the main calendar and day sidebar. Reduce the gap between timer rails and schedule cards, and refresh schedules in the mounted sidebar after changes sync from another device.
- **Search:** opening search from the calendar now expands the full search workspace by default. Created-time sorting supports newest-first and oldest-first for tasks and schedules, and remembers your choice.
- **Mobile task details:** fix the top of the drawer being clipped when dragged to fullscreen, and update its layout when the document tab bar appears or hides.

## What's new in 3.5.0

- **Summaries**
  - Enable **Note** to include task notes in summaries and daily and weekly reports, with line breaks preserved.
  - Linked schedules appear under their tasks by default. You can turn them off in the display fields. Recurring schedules expand into individual occurrences within a date range with an end date. With no end date, each series is listed once with its recurrence rule.
- **Kanban and board sets** now show the parent task name below the note on cards. Board sets in **Card style** use each sub-board's configured background color.
- **Calendar** compact search updates task results in place so the calendar no longer flickers as you type.
- **Timeline** keeps the task list and timeline rows aligned when scrolling vertically and avoids unnecessary horizontal updates.

## What's new in 3.4.9

- **Calendar and schedules:** use **Schedule block fields** to show the linked task's status, importance, and custom select labels on timed schedules. Fix titles containing block references and remove duplicate display toggles from calendar settings.
- **Timer records:**
  - Change or remove the linked task, switch between focus, stopwatch, and break, and undo saved edits. Changing only the task or mode leaves overlapping records intact. Editing requires an updated Dock Tomato plugin.
  - Task search opens in a floating dropdown without resizing the editor. Results are borderless, highlight on hover, support keyboard selection, and close when you click outside.
  - Deleted records now disappear from the main calendar and right-side day panels.

## What's new in 3.4.8

- **Calendar and focus records:**
  - Add a default **Rail** style for timer records, with a **Cards** option in the sidebar's **Pomodoro** header. Both the main calendar and right-side day panels support hover details and click-to-pin.
  - Show running focus, break, and stopwatch segments with minute-by-minute updates. Highlight schedules and focus records linked to the same task on the same day in both directions, and improve detail positioning in narrow panels and zoomed layouts.
  - Add **Add focus record** in the sidebar and **Convert to focus record** on schedule cards. Conversion uses the current time range and linked task while keeping the schedule. Conversion and time adjustments trim overlapping records and support undoing the latest change; update Dock Tomato to use the new record actions.
- **Kanban and whiteboard:**
  - Add **Start date** before **Due date** in card field settings, with click-to-edit and an option to keep the field visible when unset.
  - Reduce bottom spacing in clean-style cards with subtasks.
- **Task details:** fix the new-task dialog being obscured when creating a subtask or sibling task from the top-right **More** menu.

## What's new in 3.4.7

- **Calendar and schedules:** in full search, enable **Schedule** under **Search scope** to find titles and notes, or search schedules alone. Results jump to the corresponding calendar date; recurring schedules show the current or next occurrence. Fix the first attempt to clear a task date occasionally failing while schedules load.
- **Search:** add **Select all** and **Restore default** scope actions. When the current view has no matching tasks but full search has results, show a link to full search.
- **Kanban and board sets:** completed-only columns now load more as you scroll, independently of the checklist's **Load more** control. Improve batch rendering to reduce stutter with many completed tasks in board sets. Fix the AI workbench failing to open in board sets.
- **New tasks:** keep the dialog height stable when the remark field gains or loses focus, while still resizing to fit its content.
- **Semantic dates:** fix only the first task being recognized after editing several tasks and opening the manager from an icon or another entry point.
- **Task loading and refresh:** batch document metadata and attribute reads, reduce duplicate queries and index/snapshot writes, and prevent stale data from replacing newer task state during concurrent edits or document-group switches.

## What's new in 3.4.6

- **Task timers:** context-menu and task-detail timer sliders now start at the task's estimated duration minus time already spent, with one-minute adjustments and support for estimates over three hours. Tasks without an estimate, or with no time remaining, use the configured default duration.
- **Calendar and schedules:** opening linked task details from a schedule in the right sidebar now shows a centered dialog on desktop. Unify linked-task checkbox sizing and checked styles in schedule details and the editor.
- **Kanban:** tighten the spacing above subtasks in clean-style cards.
- **Task details and focus records:** fix document location labels staying stale or reverting after moving a task between documents. When a Pomodoro ends, refresh the linked task's spent time and Pomodoro count immediately in Kanban, checklist, and other task views, including open task details.
- **Top bars and narrow layouts:** move **Settings** into the menu, remove the narrow top bar's icon-folding button, and refine button spacing and the board-set selector layout.

## What's new in 3.4.5

- **Calendar and schedules:** In the schedule editor, select **Go to** under **Linked task** to jump straight to the original task in SiYuan. The editor also fits better in narrow panels.
- **Board sets:** Fix unresponsive dropdowns when editing sub-boards on mobile. Preserve document group order when switching board sets.
- **Narrow layouts:** Hide the parent task tree badge in rule management and hide the view switcher's scrollbar while keeping horizontal scrolling.
- **Settings sync:** Use the plugin settings file as the source of truth to reduce inconsistencies caused by merging individual settings. Refresh controls such as the view switcher and shortcut sidebar after sync.
- **Task loading:** Improve cache reuse and first paint, and reduce repeated reads of documents with no tasks when switching views or board sets. Fix freezes across many documents and truncated results in batch queries.

## What's new in 3.4.4

- **Filters:** add a **N days ahead and later** date condition that starts with the selected full day and includes every later date. Add a per-rule **Keep the full parent task tree when a subtask matches** option that shows the matched task's top-level parent and all descendants; completion visibility still applies.
- **Rule management:** simplify rule summaries and the rule editor with wider field, operator, and sort controls, consistent dropdown styling, and a compact mobile layout. Remove the redundant separate apply row.
- **Board sets:** keep the manager inside the viewport as more sub-boards are added, with an independently scrolling sub-board list and delete controls separated from the list. Deleting a sub-board now removes only its column definition while preserving its filter rule and tasks.
- **Narrow top bars:** keep the **New task** button visible by default and use consistent compact spacing for top-bar icons.

## What's new in 3.4.3

- **Full search:** expand the search bar into a full search workspace that finds tasks across all document groups and archived documents. Filter results by status, sort by relevance or creation time, load more while scrolling, and open a result directly in task details.
- **Date filters:** add **Tomorrow**, **Day after tomorrow**, and relative date ranges. Date conditions now use full local calendar days, and a start-to-due range condition can match tasks that contain the selected relative range.
- **Whiteboard:** add a **Link cards** mode. Click the first card, then the next card to connect them in order; the next card becomes the new starting point so you can build a continuous chain. The mode stays active until you click the canvas or press Esc. On mobile and in the Dock, zoom and fullscreen move to **More** to keep the toolbar compact.
- **Board sets and mobile details:** enable the calendar side dock in board sets and use the same view-mode policy for its top-bar button and mounting. Update remarks on mounted board-set cards immediately after saving task details. Retry a transient empty document scope on the first board-set switch and avoid caching that empty result, instead of requiring a manual refresh. Remove duplicate board-set switching and configuration from the narrow-screen menu footer. Fix clipped CJK labels in top-bar selects, and make task or subtask title taps on mobile focus the title editor and open the keyboard.
- **Calendar:** prefer holiday-cn's mirror of China's official State Council holiday notices, and add the 2027 holiday and make-up-workday schedule.

## What's new in 3.4.2

- **Board sets:** add a **Board sets** view that combines independent sub-boards in one workspace. Each sub-board can use its own document scope (all documents, multiple document groups, a tab group, or selected documents), filter rule, grouping, color, and order. Manage and switch sets from the top bar, save them as shortcuts, and restore the last opened set. The free version includes one board set; full features unlock more. A task may appear on several sub-boards, while card-to-card nesting stays within the same sub-board.
- **Views and loading:** reorder enabled views and switch the desktop top and narrow-screen bottom switchers between text and icons; icon buttons show their names on hover. Mobile and Dock top bars can fold secondary actions to preserve space. Board sets and Kanban paint from cached projections or skeletons, including a skeleton-first mobile Kanban, refresh changed documents in batches, and restore cached filtered views only when their task data is still current. Task-count metadata and snapshots resolve in parallel, and normalized status lookups are reused, speeding up priority-score sorting and cache recovery while keeping virtual recurring instances from breaking task-count checks.
- **Summary:** a bounded summary date filter now includes unfinished tasks when any part of their start-to-due range overlaps the selected interval. Start date can be shown as an independent optional column; completed tasks continue to use their completion date.
- **Fixes:** remove duplicate disclosure arrows from the attachment document creator and document-group picker. Keep the open task-detail location synchronized after cross-document moves, and improve mobile and IME timing for semantic-date suggestions. Complete document scopes now include an explicit SQL limit so SiYuan's default page size cannot truncate them; document-grouped board-set columns finish loading later groups without requiring a scroll, and collapsing one document group no longer replaces other sub-board lanes.

## What's new in 3.4.1

- **Rich task names:** task details, subtask names, and the **Edit task** dialog use a rich title editor that shows bold, italic, inline code, highlight, links, and block references as formatted text. A link or reference opens an action panel to jump to its target, change its address or reference target, follow the original block name, or keep text only. Paste and copy keep the formatting, saving keeps links and references intact, and names keep their links after a restart.
- **Editable completion time:** click the completion time in table and timeline views, in the quickbar, or in task details to choose a new date and time. Only completed or abandoned tasks accept edits; recurring and check-in tasks show a notice, and an unchanged or empty value cancels without writing.
- **Summary:** filter by custom single- and multi-select columns, including **Not set**, and choose which of those columns appear. Status and importance accept multiple selections, and weekly and daily reports show group counts with the configured fields.
- **Views and document groups:** document and heading group names render block references and links in checklist, table, timeline, Kanban, and whiteboard, and still open their document. Document-group settings now merge field by field when switching or syncing groups, so a sync or reload no longer restores stale groups; unchanged settings are not rewritten, and name-only changes refresh views without reloading tasks. Deleting a document group now asks for confirmation in a dialog that fits narrow screens.
- **Semantic dates and task creation:** editing a task in its original document now offers date recognition even when the task is outside the current group, without adding it to the group. Queued tasks share a single confirmation (up to 50 tasks) and remain pending while the plugin page is hidden. Creating a subtask or sibling task shows the pin control again and follows the default pin setting.

## What's new in 3.4.0

- **Calendar and sync:** add one-way CalDAV upload to NAS or iCloud calendars, with calendar discovery, target selection, and manual or automatic upload from this device. CalDAV shares ICS scope and content settings and works with ICS upload turned off. The top bar's **Upload calendar now** button uploads through all enabled channels.
- **Quadrant groups and Kanban:** drag tasks between quadrants in checklist, table, and Kanban views to update importance and due date together according to the target rules. Empty quadrants remain available as drop targets, with consistent date matching and updated counts. Check-in tasks and conflicting rules show a prompt.
- **Quick add:** pin a task before creating it. Configure the pin button in display field settings; on mobile it starts in **More**. Refine toolbar and picker hover feedback and prevent highlights from sticking after touch input.
- **Whiteboard sequence mode:** linked subtasks now reveal later steps in order without detaching them from the parent card. Independent chains advance separately; fix blocked steps under unfinished parents and hidden subtasks reappearing in Kanban.

## What's new in 3.3.9

- **Calendar schedules:** when adding a schedule from a task in the Dock sidebar, the editor stays over the current task details instead of jumping to the left of the main view. Changing the start time preserves the original duration and moves the end time with it, avoiding invalid start/end boundaries.
- **View recovery and Kanban:** validate the current navigation context before restoring UI from an older snapshot, preventing stale document, view, detail, or homepage state from replacing newer navigation. After a field edit moves a task to an off-screen Kanban column, scrolling to that column now loads its card instead of leaving a blank column.
- **Summary:** bounded date filters now use the due date for unfinished tasks and the completion date for completed tasks. Due and completion dates are independent summary fields, and date grouping uses the applicable task date.

## What's new in 3.3.8

- **Mobile task details:** scroll a long status picker directly without first expanding the detail sheet. The first tap now opens the Copy submenu in the task More menu, while mouse hover remains supported.
- **Calendar schedules and ICS:** when creating a schedule from a task in the Dock sidebar, the editor stays over the current task details instead of jumping to the left of the main view. Changing a schedule's start time now preserves its original duration and moves the end time with it, avoiding invalid start/end boundaries. Task-manager and ICS-upload topbar entries use stable identities to prevent icon placeholder and visibility problems, and WebDAV, S3, and sync-scope fields use a clearer stacked layout on narrow screens.
- **Sync:** schedule task-index and snapshot cache refreshes after a successful synchronized data refresh instead of running an independent refresh pipeline, reducing duplicate work while retaining pending work when the view is hidden or not ready.

## What's new in 3.3.7

- **Task templates:** create reusable parent-child structures from **More → Task templates** in quick add, with starter templates for feature releases, articles, and weekly planning. Manage, copy, reorder, and edit templates; select branches and replace `{{主题}}` with the current topic. Tasks are created in the background, and retrying after an interruption continues only the remaining tasks.
- **Calendar and ICS subscriptions:** publish ICS feeds to S3-compatible storage, including MinIO and R2, with manual settings or this device's SiYuan S3 configuration. The subscription URL is generated automatically, supports direct or proxied access, and is verified after upload. LianDi, WebDAV, and S3 now share the fixed `task-horizon.ics` filename; existing randomly named feeds need the new URL. Sync scope is now a separate calendar settings section with clearer WebDAV and S3 guidance.
- **Settings sync:** improve reloading of synchronized task-count badge, search scope, per-document heading, whiteboard navigator, and task-template settings.
- **Fixes:** text undo and redo no longer trigger a completion prompt or check-in update when the checkbox is unchanged, and related shortcuts resolve only the task at the caret. Uninstalling also removes the derived document-scope cache while preserving tasks and settings.

## What's new in 3.3.6

- **English interface:** switch between English, Simplified Chinese, or the SiYuan interface language in Appearance settings.
- **Task handling:** completed parents can be reopened with their subtasks reset; dated subtasks no longer send parent tasks to the unscheduled group, and creating a subtask keeps its details view on the right task.
- **Mobile and calendar:** reserve space above the mobile view switcher for expanded subtasks; refine calendar time-axis labels and all-day collapse controls.

</details>

![Task Horizon preview](preview.png)

## Install or update

Requires SiYuan 3.8.4 or later.

- **Marketplace:** open SiYuan's Settings → Marketplace → Plugins, search for **Task Horizon** (任务管理器), install it, and enable it under downloaded plugins.
- **Manual installation:** download `package.zip` from the [latest release](https://github.com/5kyfkr/siyuan-plugin-task-horizon/releases/latest), extract it into `{workspace}/data/plugins/siyuan-plugin-task-horizon/`, then restart SiYuan and enable the plugin.

For updates, use the marketplace or replace the plugin files with the new release. Keep the plugin folder name `siyuan-plugin-task-horizon`.

The separate community English fork has a different plugin storage folder. Back up your workspace before transferring its settings to this official plugin.

## Choose your language

Open Task Horizon's **Settings → Appearance → Font size & density → Interface language** and choose:

- **Follow SiYuan:** use the SiYuan interface language; unsupported languages fall back to English.
- **简体中文:** always use Simplified Chinese.
- **English:** always use English.

The preference is saved with plugin settings and follows SiYuan synchronization across devices. With Follow SiYuan selected, each device uses its own SiYuan language. Click **Reload interface** after saving to apply a change.

Task titles, notes, document names, and custom status, group, and field names keep their original text. Interface language does not change stored dates, time zones, or task markers.

## Get started

1. Open Task Horizon from its top bar button, command, or task dock.
2. In **Settings → Tasks**, add the documents or notebooks you want to collect. Include child documents when needed.
3. Choose a document group and a view. New installations include recommended filters such as Incomplete, Today, Overdue, Next seven days, and Unscheduled.
4. Create a task with quick add or use existing SiYuan task list items. Configure a default destination document for faster capture.
5. Edit a task in its details panel or enable the quickbar to edit fields directly in SiYuan documents.

If the workspace is empty, check the selected document group and its source documents, then check the active filter. Updates preserve existing custom filters.

See the [full Chinese usage guide](https://ld246.com/article/1793325419094).

## Views and navigation

| View | Use it for |
| --- | --- |
| Homepage | Project progress, overview, completion trends, heatmap, and focus statistics |
| Checklist | Daily work with nested tasks, notes, and compact task fields |
| Table | Compare and edit tasks using configurable columns |
| Timeline | Task date ranges and dependencies |
| Kanban | Group tasks into columns and move tasks between them |
| Board sets | Combine independent Kanban-style sub-boards with separate scopes, rules, and grouping |
| Calendar | Tasks, schedules, reminders, and supported focus records |
| Whiteboard | Arrange task cards, notes, frames, drawings, and connections |

Document tabs, document groups, shortcuts, and filters control the scope. Search, grouping, and sorting help narrow larger collections. The task dock and mobile fullscreen entry provide additional ways to open the workspace.

## Tasks, fields, and editing

- Edit importance, status, start and due dates, time, estimated duration, notes, attachments, and supported custom fields.
- Add subtasks, move tasks, pin important tasks, and batch-edit supported fields.
- Create reusable parent-child structures from **More → Task templates**. Choose a template from its submenu, select branches, and replace `{{主题}}` with this creation's topic. The template toolbar shows only the existing document-location control. Manage templates from the submenu in plain entry mode. Submitting closes quick-add and continues task creation in the background; the next quick-add opens in plain entry mode.
- Customize columns, card fields, document colors, and desktop and mobile presentation settings.
- Combine filter conditions and sorting. Importance and the configurable priority score are separate fields.
- Configure completion, archive, recycle, and delete behavior. These actions may update the underlying SiYuan document.

Default native task markers are `[ ]` for to-do, `[/]` for in progress, `[X]` for done, and `[-]` for abandoned tasks on supported hosts. Customize status names and colors in task settings. Compatibility modes may use a reduced marker set.

## Repeats, review, and reminders

Configure repeating tasks from task details or the date controls. Modes include scheduled repeats, repeats calculated after completion, check-ins, and spaced review where supported.

Check-in tasks record completion for individual dates. To permanently finish one, turn repeating off or switch its repeat mode. Review tasks support Again, Hard, Good, and Easy ratings.

Calendar schedules and task reminders have separate settings. Native notifications depend on the SiYuan client and its notification permissions.

Automatic date recognition proposes changes after task text is saved and editing ends. Chinese phrases and numeric date/time formats remain available in both interface languages. English expressions are enabled only when the effective interface language is English, including **Follow SiYuan** when it resolves to English. Reload the interface after changing its language.

- Relative reminders: `1day提醒吃饭`, `10min以后提醒我喝水`, `remind me in 10 minutes to drink water`, or `remind me to rest in 1.5 hours`. Chinese forms allow omitting “后” and “我”; English forms require “remind me” or “notify me”. Use one positive numeric duration with minute, hour or day units (including abbreviations and decimals). One day means 24 hours. The target time is fixed from the saved text, rounded up to the next minute, and does not move while waiting for confirmation. Expired targets must be edited and recognized again.
- English dates and times: `today`, `tomorrow at 9am`, `tonight at 8`, `in 3 days`, `next Friday`, `May 30, 2027`, `30 Nov`, and `3:30 PM`. Bare weekdays use the nearest occurrence, including today; “this” and “next” refer to the current and following Monday-based week. A month/day without a year uses the current year, matching the Chinese rule.
- Start, due and range expressions: `start tomorrow`, `due Friday`, `deadline 2026-11-27`, and `from Monday to Friday`.
- English repeats: `daily at 9am`, `every 2 days`, `every weekday`, `every Monday and Friday`, `every month on the 15th`, `the last Friday of every month`, and `every year on May 1`. These use the existing repeat rules and first-date calculation; recurring reminders remain optional.

Relative reminders use the existing task-reminder linkage, which can move the task's due date to the reminder date. Reminder expressions do not add calendar schedules. Compound durations, vague English expressions, time zones and minute/hour repeats are not supported; incomplete temporal expressions do not fall back to an unrelated clock time.

## Calendar and integrations

In **Time → CalDAV upload**, enter your NAS or iCloud CalDAV server URL and credentials, discover calendars, select a target, and upload manually or enable automatic upload on this device. Scope and content settings are shared with ICS upload, which can remain off. Upload is one-way: external edits are not imported into Task Horizon.

ICS subscriptions can publish to LianDi, WebDAV, or S3-compatible storage including MinIO and R2. In **Time → ICS upload**, choose **S3 / MinIO / R2**, enter the API endpoint, region, bucket and credentials, then click **Update now**. You can also reference this device's SiYuan S3 settings. Every provider uses `task-horizon.ics`, with no random suffix or filename setting. The plugin generates the subscription URL from the destination settings; copy it after a successful upload. Later publications overwrite the same file and verify its contents. Changing the bucket, directory or public domain changes the URL and requires subscribing again. Existing subscriptions using a randomly named file must switch to the new URL after uploading.

For local MinIO, enable **Path Style** and use **Auto** or **Direct**. Configure MinIO CORS to allow `GET` and `PUT` with the `Content-Type` and `Cache-Control` headers from your SiYuan origin. The subscription file must allow anonymous reads and be reachable by your calendar app. R2 needs a public bucket URL or custom domain in **Public access URL**. Credentials synchronize with plugin settings and are excluded from manual exports. Calendar name and content options are grouped under **Sync scope**.

For a manual S3 configuration, enter the endpoint, region, bucket name and matching access key pair. The storage directory is optional, and Path Style and connection method usually keep their defaults. Reusing SiYuan's S3 settings hides the inherited fields.

| Service | Endpoint example | Region | Public access URL |
| --- | --- | --- | --- |
| Amazon S3 | `https://s3.us-east-1.amazonaws.com` | The bucket's region, such as `us-east-1` | Leave empty for automatic generation, or use your bucket's public base URL |
| MinIO | `http://192.168.1.10:9000` (API address) | Usually `us-east-1`; use the administrator's setting | Optional; for example `https://files.example.com/calendar/` for a bucket named `calendar` |
| Cloudflare R2 | `https://ACCOUNT_ID.r2.cloudflarestorage.com` | `auto` | Required: a public bucket URL or a domain bound to the bucket, such as `https://calendar.example.com/` |

Public access URLs identify the bucket root. The plugin appends the storage directory and fixed filename. See [R2 endpoint and region settings](https://developers.cloudflare.com/r2/api/s3/api/) and [R2 public access](https://developers.cloudflare.com/r2/buckets/public-buckets/).

WebDAV has three fields: a directory URL, username and password. For Nutstore, create a `task-ics` folder, enter `https://dav.jianguoyun.com/dav/task-ics/`, use your account email, and generate an app password under **Account information → Security options → Third-party app management**. The plugin writes `task-horizon.ics`; omit the filename. [Nutstore app password instructions](https://help.jianguoyun.com/?p=2064)

The displayed WebDAV URL excludes credentials. A calendar supporting HTTP authentication needs the account and app password entered separately. Other calendars need a URL that directly returns the ICS file; a share page alone is insufficient. WebDAV requests run on the SiYuan server, whose proxy may reject local NAS addresses, so confirm the service is reachable from that server. Public WebDAV URLs must use HTTPS.

The calendar supports day, week, month, and list presentations, task editing, schedules, and an optional sidebar. Configure working days, holidays, display options, and reminders in time settings.

In **Time → Schedule & display**, **Official holiday data** offers two modes:

- **Automatic** uses saved or synced official holiday data and downloads only missing years as needed. After a failed download, it retries only when that year is needed again and at least 30 minutes have passed.
- **Manual** uses existing data for the calendar, reminders, and exports. **Update holidays for this year and next** downloads both years, even if their data is already available. Failed updates can be retried immediately.

Neither mode contacts external holiday services while offline. Saved or synced data remains available, and official updates do not overwrite personal holidays.

Optional integrations include Dock Tomato for focus and Pomodoro statistics, supported points plugins, and calendar ICS publication. Enable the integrations you use and configure their data sources and permissions.

ICS publication can send task or schedule titles and times to an external destination. Review the selected scope and destination before enabling it.

## AI assistant

Task Horizon provides a SiYuan Agent workbench and a legacy AI mode. Configure the mode and provider in AI settings. Available functionality depends on the SiYuan version, provider, permissions, and plugin license.

The workbench can use tasks, documents, and the current view as context. Built-in workflows help capture tasks, plan schedules, review progress, and prepare templates. Scheduling rules describe default durations, available time, blocked periods, and document or group overrides.

Review proposed writes and tool permissions before applying changes. Scheduled AI events have separate execution and output settings. Your conversations, prompts, presets, and edited skills remain user content and are preserved when changing language.

## Settings and data

Settings cover tasks, views, time, appearance, AI, rules, data, and licensing. Use settings search to find individual controls.

Task content remains in SiYuan documents. Plugin settings and metadata are stored under `data/storage/petal/siyuan-plugin-task-horizon/` in the workspace, with local caches for supported features. SiYuan handles workspace synchronization.

Back up your workspace before a large import, storage migration, or archive/delete configuration change. Data settings include supported import, export, and settings backup options, including TickTick CSV import and spreadsheet export.

## Licensing and support

Some advanced features require activation. Open the licensing page in plugin settings for current features, plans, payment instructions, and activation controls. Both interface languages use the same plugin identity and activation.

- [Report a bug or request a feature](https://github.com/5kyfkr/siyuan-plugin-task-horizon/issues)
- [Releases and update notes](https://github.com/5kyfkr/siyuan-plugin-task-horizon/releases)
- [Full change history](https://github.com/5kyfkr/siyuan-plugin-task-horizon/blob/main/CHANGELOG.md)
- QQ community: **758666272** ([join](https://qm.qq.com/q/MRkXe3Z00U)); discussion is primarily in Chinese.

Include the plugin and SiYuan versions, client type, reproduction steps, and relevant screenshots when reporting a problem. Remove private task content and credentials.

## FAQ

**Why are there no tasks?** Add source documents or notebooks to the current group. Check the active filter and completed-task visibility.

**Why are some names still Chinese?** Names stored in documents or custom settings are preserved. Renaming user content is independent of the interface language.

**Why did another device keep the previous language?** Let SiYuan synchronize plugin settings, then reload its interface. With Follow SiYuan selected, check that device's SiYuan language.

**Do I need to reinstall or reactivate for English?** Both languages use the same package, storage, and activation. Change the language in settings.

## Contributing

Translations live in `i18n/en.json` and `i18n/zh-CN.json`. Use stable semantic keys and named parameters. See the [translation guide](https://github.com/5kyfkr/siyuan-plugin-task-horizon/blob/main/docs/i18n.md) and [test instructions](https://github.com/5kyfkr/siyuan-plugin-task-horizon/blob/main/scripts/README.md).

Changes to user workflows should update both README files in the same change. Fixes that do not alter usage only need a note in `CHANGELOG.md`.

## Credits

Task Horizon is created by **5kyfkr**. Thanks to the contributors and sponsors, including **bytemain** and **ProgramFan**. Initial English wording draws on [5pyd3r1's community English fork](https://github.com/5pyd3r1/siyuan-plugin-task-horizon-en), under the project's MIT license.

Dependencies include SiYuan, FullCalendar, Basecoat UI, and SheetJS. See their respective licenses and source credits.

For funding information, see the repository or plugin settings. The [Chinese README](README.zh-CN.md) retains all existing acknowledgements, sponsors, donation information, and historical release notes.
