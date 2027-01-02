# Hestia — web app

Angular 22 frontend of **Hestia**, a personal "everything app". Its first module, **Money**, is the Personal Finance Insights app: where the money goes, what is
coming, and what you are worth, from the bank statements you import.

## Look: "Hearth"

Hestia should feel like home, not like a bank. The identity is called **Hearth** (chosen 2026-10-15):

- **Logo:** a cream house on terracotta, whose doorway is a glowing hearth (`shared/ui/logo`, `public/favicon.svg`).
  The line icon `logo` is the same house.
- **Colours:** cream canvas `#FAF6EF`, warm white cards `#FFFDF9`, charcoal ink `#2B2622`, terracotta `#B5562F`
  (primary), sage `#4F7A4A` (good), and a warm accent for each module on Today (`data-accent`, in `styles.scss`).
  Dark mode is an evening room: brown-black canvas, lighter cards, warm light ink.
- **Type:** Fraunces with soft serifs (`--hestia-display-font`) for page titles, section names and the big figures;
  Inter for the rest.
- **Layout:** one menu (the sidebar). A module's own pages are a row of tabs above them (Money). The account is a small
  card with a menu; hiding amounts, dark mode, and collapsing the sidebar are three icon buttons.

## The shell and the modules

The main menu is the same as on Android: **Today**, **Calendar**, **Add**, **Modules** and **Search**. On wide
screens it is the sidebar, which lists the modules and the Timeline itself, so it has no Modules entry. On narrow screens
it is a bottom bar, with Add as the centre action; the Modules page then has the modules, the Timeline, and the account
actions.

| Page      | Path           | What it shows                                                                                                                     |
| --------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Today     | `/today`       | Cards from the Today API: Money tiles, "Needs attention", modules still to come                                                   |
| Timeline  | `/timeline`    | What happened in all modules, day by day (below)                                                                                  |
| Add       | `/capture`     | "Add transaction", "Import statements", "Add document", "Add task", "Add item", "Add person", "Quick note" and "Write in journal" |
| Modules   | `/modules`     | Every module: Money, Documents, Tasks, Home, People and Journal                                                                   |
| Search    | `/search`      | One search across all modules (below)                                                                                             |
| Money     | `/money/…`     | The finance pages below, with their own sub-menu                                                                                  |
| Documents | `/documents/…` | Receipts, warranties, leases and other papers (below)                                                                             |
| Tasks     | `/tasks/…`     | To-dos and repeated home tasks (below)                                                                                            |
| Home      | `/home/…`      | Rooms, the things in them, their value and their upkeep (below)                                                                   |
| People    | `/people/…`    | Birthdays, gift ideas, lent items, and who to reach out to (below)                                                                |
| Inbox     | `/inbox`       | Quick notes to sort later (below)                                                                                                 |
| Journal   | `/journal`     | One entry a day, the streak, and the same day in other years (below)                                                              |

`/` opens Today. The modules are listed once, in `core/modules/module-registry.ts` (name, icon, route and status);
the Modules page, the sidebar and Today read that list. To add a module, add it there and give it its routes.

**Today** reads `GET /api/today` (Hestia.Api, Today module). The server makes all cards and their rules; the page
only shows them:

- The tiles of each module in a grid (Money first), then one "Needs attention" list for all modules.
- The server sends raw values. A card text has placeholders such as `{difference}`, and `features/today/today-text.ts`
  fills them with the app's formats: amounts as on every page (hidden in privacy mode), days as "Jun 30, 2026".
- A module with the status `Partial` shows a short note above its tiles. A module with the status `Failed` shows an
  error with "Retry". The other modules keep their cards.
- "Refresh" asks the server for a new answer (`?refresh=true`), past its 30-second cache. A statement import or a
  new transaction from this app does the same.
- A card link is a route of this app. The page keeps its query string and its fragment, for example
  `/money/rules#unsorted` or `/money/transactions#import`.

The models are in `core/models/outputs/today-output-dto.ts`, written by hand from the Hestia OpenAPI document.

The Money sub-menu:

- **Overview:** the Dashboard (`/money`), Net worth, Investments and Review.
- **Spending:** Transactions, Budgets and Subscriptions.
- **Setup:** one tab; it opens a second row with Accounts, Categories, Tags and Rules.

"Import statements" is at the top of the Money sub-menu, and on the Add page.

"Add transaction" is on the Transactions page and on the Add page (the same as "Expense" on Android). Both
buttons open the same form over the current page: `TransactionAddLauncher` opens it, the shell shows it, and
`TransactionAddPanel` saves it. The panel is the only code that adds a transaction. After a save, the pages that show
transactions load again (`DataChangesService`), and a notification has a "View" link that opens the new transaction in
`/money/transactions` (a link to one transaction, below). The next transaction starts on the same day and account,
also when it is added from the other button.

**Old addresses.** Before Money was a module, the finance pages were at the top level (`/transactions`, `/budgets`,
`/net-worth` and so on). Each old address opens the same page under `/money`, with its query string and fragment, so
bookmarks and links from the Android app keep working: `/transactions?categoryId=…` opens
`/money/transactions?categoryId=…`. The list is `LEGACY_FINANCE_PATHS` in `features/money/money-paths.ts`.

## The Money pages

**Dashboard.** Four tiles: spent this month (against a usual month at the same point of the month), left over
this month, net worth (and its change since last month) and budgets over their limit. Under them, **Needs attention**
lists what wants a look, each linking to where it is dealt with:

- budgets over their limit;
- no statement imported for more than a week;
- an account whose statements stop before last month;
- a subscription whose price changed;
- transactions left in Other because no rule names their merchant.

The server makes these items (`GET /api/alerts`, the Alerts module of HestiaBackend), so the dashboard and Today show
the same ones; the web app has no copy of the rules. The dashboard shows the alerts of the Money module, in the
server's order (most severe first, then newest), with the same list as Today (`features/today/attention-list/`):

- After a statement import or a new transaction from this app, it asks for a new check (`?refresh=true`).
- When the last check was `Partial`, a short note shows above the stored items. When it `Failed`, the list shows an
  error with "Retry" (a new check). The rest of the dashboard still shows.
- When `/api/alerts` answers 404, the list does not show, and there is no error.

The models are in `core/models/outputs/alert-output-dto.ts`, written by hand from the HestiaBackend contracts
(`IAlertQueries.cs`).

Then:

- **Where the month is heading:** spent so far, the recurring payments still due, and usual spending for the days
  left, with each monthly and yearly budget's projected end.
- **By category:** this month's split, or each category against a usual month.
- **Budgets at a glance.**
- **Income and spending** per month, with what was left over, as a chart or a table.
- **Monthly spending** by category.
- **Investments:** what each holds, and this year's contributions and room.
- **Recent transactions.**

A category's name or chart segment opens its transactions.

**Transactions.** Search (descriptions and notes), filters (dates from presets or a custom range, category, tag,
account, what it counts as) and sorting. The page totals whatever the filters pick. Under "Over time" it spreads that
total over weeks, months, quarters or years, with a running total and the top merchants (more load 8 at a time);
clicking a bar lists that period.

Links can open the page filtered, as the dashboard's do:
`/money/transactions?categoryId=…&startDate=…&endDate=…&interval=Week&overTime=1`. Dates that match a preset show as that
preset.

**A link to one transaction:** `/money/transactions?id=<transaction id>` (make it with `transactionLink(id)` in
`features/transactions/transaction-list/transaction-list-query.ts`). The page finds the transaction
(`POST /api/Transaction/Filter` with `transactionId`; the API has no "get by id"), sets the filters to its day and
account, scrolls to it and highlights it for 3 seconds. The keyboard focus goes to its row. The address then keeps the
day and account, not the id. If the transaction does not exist or is deleted, a short message shows over the normal
list; for a deleted one, the message links to "Deleted". Today, Timeline, Search and notifications can use this link.

**A link that opens the import:** `/money/transactions#import` opens the statement import, as the "Import statement"
button does. Today's statement items ("No recent import", "Statement to import") use it (T57). The page then removes
the fragment from the address and keeps the query string, so a refresh does not open the import again.
"Statement to import" adds the account: `/money/transactions?importAccount=<id>#import` opens the import with that
account selected (T63). An account that is not in the list selects nothing. The page also removes `importAccount`
from the address.

A transaction can be:

- edited: its description, category (optionally adding a rule so similar ones follow), what it counts as, a note
  and tags;
- linked to a budget;
- given documents (below);
- deleted, which hides it: deleted ones are listed under "Deleted" to restore, and re-importing their statement
  doesn't add them back.

Transactions can also be added by hand. Ticking several opens a bar that sets a category, flow, budget or tag on all
of them at once.

**Budgets.** A budget's period is Total (everything linked), Monthly, Yearly or Custom (two dates). Any period but
Total can also count spending by itself, by categories or by a merchant (part of the description, ignoring case, so
"no frills" takes in every store of the chain). A budget counts one or the other, so the form locks the categories
once a merchant is typed, and the merchant once a category is ticked.

**Subscriptions.** Payments that come again and again (subscriptions, bills, rent), found in the last two years of
spending (`GET /api/subscriptions`, the Subscriptions module of Hestia.Api). The page groups them: **To review** (new),
**Tracked**, **Ignored** and **Stopped**. "Track" opens a dialog for a name, a reminder before each charge (an alert
on Today, and on the phone with push on) and notes; "Ignore" is for rent, transfers and the like, with "Undo". The
totals add the tracked ones only. The server keeps the decisions; a tracked subscription is also on the Calendar. A
read-only user sees the list without the buttons.

**Net worth.** What the accounts and investments hold, less what the cards owe, over the last twelve months, and each
account's latest balance (entered by hand, or from a Wealthsimple statement).

**Investments.** The GICs: what they are worth today and at maturity, the ladder (one bar per GIC from its start to its
maturity), and what comes back in each year. "Plan a ladder" splits an amount across terms and shows the return of each
rung; it saves nothing. The server calculates every value (see "Interest rules" in the backend's `docs/finance.md`). The
GICs are not in Net worth yet. The reports (what comes
back each year, the coming payments, the interest for the tax return, the return after inflation) stay closed until you
open one.

**Goals.** An amount to have on a date, with one deposit a month. The page shows the GIC to buy next (the account, the
term, the amount), the totals before and after tax, the gap and two ways to close it, and each GIC by year. "I bought it"
records the real GIC, and the plan uses it. "Rates" has the rates of the banks that you enter; "Tax and limits" has the
tax rate, the FHSA deposits, and the limits by year; "Versions" compares the kept plans. A value that is missing is asked
for, never guessed. The server calculates the plan (see "Savings goals" in the backend's `docs/finance.md`).

**Review.** A month or a year against the one before:

- spending and income;
- spending per month;
- each category, and what changed most;
- where the most went;
- the biggest purchase;
- days without spending.

**Rules.** Category rules, checked in order (first match wins; move them up or down), and flow rules. "Sort them" lists the
merchants left in Other because no rule names them; picking a category adds the rule and applies the rules.

**Categories and tags.** Names and colours, used everywhere they show. Tags are your own labels across categories
("Vacation 2026"); a tag on a row filters the list by it.

## Documents

The Documents module keeps scans and photos of receipts, warranties, leases, tax slips, insurance policies and
manuals. It uses `/api/documents`, the Documents module of HestiaBackend.

| Page   | Path              | What it shows                                                                  |
| ------ | ----------------- | ------------------------------------------------------------------------------ |
| List   | `/documents`      | Kind filters, a search, "Expire soon" (the next 30 days), and all documents    |
| Add    | `/documents/new`  | The upload: files (pick or drop) and details                                   |
| Detail | `/documents/<id>` | Details (edit), files (view, download), the text read from them, links, delete |

- **List.** The kind filters and the search are in the address (`/documents?kind=Warranty&q=kettle&page=2`), so the
  way back from a document keeps them. The search is the server's full-text search: titles, tags, notes and the text
  read from the files, best match first. A small label shows a document whose text is still being read, or could not
  be read.
- **Add.** One document can have several files (for example the pages of a lease): PDF, JPEG, PNG, HEIC or WebP, up to
  25 MB each and 100 MB together. The browser checks the type and the size before the upload; the server checks them
  again, and its reason shows when it refuses. The title starts as the name of the first file. After the upload, the
  document opens. "Add document" is also on the Add page.
- **Detail.** Images show on the page. PDFs and images open in a new tab (`?inline=true`), and every file can be
  downloaded. HEIC files are a download only, because most browsers do not show them. The page cannot show a PDF in a
  frame: the security headers forbid frames. The server reads the text of the files in the background (OCR). While it
  does, the page loads the document again every 3 seconds, for at most 2 minutes. When the OCR failed, the page shows
  why, with "Run OCR again".
- **Links.** One card has the links to Money, tasks, items and people, with one "Add link" menu. "Transaction" lists the recent transactions, or the ones whose description matches a search.
  Each link shows the transaction (description, day, account, amount) and opens it in Money (`transactionLink(id)`).
  A deleted transaction shows as "Deleted".
- **On a transaction.** The edit dialog of a transaction (Money › Transactions) has a "Documents" section: the
  documents linked to it (`GET /api/documents/by-link?kind=Money.Transaction&id=…`), each opening its page.
  "Add document" opens `/documents/new?transactionId=<id>`: the kind starts as Receipt, the page names the transaction,
  and after the upload it links the new document and goes back to the transaction. If the link fails, the document
  opens, so it can be linked there. "Link an existing document" searches the documents (the 5 newest, or the best
  matches) and links one. The transaction list has no documents icon: it needs one request per row.
- **Today.** The Documents "Needs attention" items ("expires soon") link to `/documents/<id>`.
- A read-only user can only read (T60). The pages hide the write actions: "Add document", edit, delete,
  "Run OCR again", link and unlink. The upload page says "This account can only read documents." in place of the
  form. If the server still refuses a change with 403 (for example a scope that changed after the sign-in), the page
  says the same text.

The models are in `core/models/outputs/document-output-dto.ts`, written by hand from the HestiaBackend contracts
(`DocumentDtos.cs`). The pages are in `features/documents/`.

## Tasks

The Tasks module keeps to-dos and repeated home tasks, for example "Water the plants, every 4 days". It needs
Hestia.Api (`/api/tasks`, the Tasks module of HestiaBackend).

| Page     | Path          | What it shows                                                                 |
| -------- | ------------- | ----------------------------------------------------------------------------- |
| List     | `/tasks`      | A quick add field, the open tasks in sections, and the last done tasks        |
| New task | `/tasks/new`  | All the details of a new task (Add opens it; a document opens it too)         |
| Task     | `/tasks/<id>` | Done and undo, the details and the repeat (edit them), links, history, delete |

- **List.** The quick add takes a title; Enter adds it. It is due today, or on the day that the small menu next to
  it sets (tomorrow, in a week, no date, or a day from a calendar). The open tasks show in sections: "Overdue",
  "Today", "Upcoming" (the next 7 days), "Later and no date", and "Recurring" (each repeated task with its rule and
  next date). A repeated task that is due today or overdue also shows in that section, so it can be ticked. A
  checkbox marks a task done, and a toast offers "Undo". "Done" (the last 20, newest first) is collapsed, and loads
  when it opens; there, the checkbox undoes the done. The tag filter and the search are in the address
  (`/tasks?tag=garden&q=water`); a tag on a row filters by it. `/tasks?due=overdue` shows only the overdue tasks,
  with "Show all" (the Today alert for many overdue tasks links there).
- **Days.** "Today" is the day of the server (`date` in `GET /api/tasks/summary`), because the server decides what is
  overdue. Until that answer comes, the page uses the day of the browser.
- **Task.** The details are the title, the due date, the tags, the notes, and the repeat: every N days, weeks,
  months or years, either "After each done" (from the day it was done) or "On a fixed schedule" (from the due date).
  A repeated task without a date is due today. "Mark done" on a repeated task moves its date; the task stays open.
  "Undo the last done" puts back the last one. The page shows the last 10 times the task was done.
- **Links.** "Link to a document" (a search of the documents) and "Link to a transaction" (the picker of the
  document page). Each link shows the document (title, kind, expiry) or the transaction (description, day, account,
  amount), and opens it. Unlink with a confirmation.
- **On a document.** The document page has a "Tasks" section: the tasks linked to it
  (`GET /api/tasks/by-link?kind=Documents.Document&id=…`), with their checkboxes. "Add task" opens
  `/tasks/new?documentId=<id>`: the new task links to the document, and the page goes back to it. For a document
  with an expiry date, the task starts as "Renew <title>", due 14 days before the expiry (or today, if that day is
  past).
- **The menu badge.** The Tasks entry in the sidebar shows the overdue count from `GET /api/tasks/summary`. It loads
  again after each change from this app (`DataChangesService`), as Today does.
- A read-only user can only read: no quick add, no "Add task", and no done, edit, delete, link or unlink. The
  checkboxes show, but are off.

The models are in `core/models/outputs/task-output-dto.ts` and `core/models/inputs/task-input-dto.ts`, written by
hand from the HestiaBackend contracts (`TaskDtos.cs`). The pages are in `features/tasks/`.

## Home

The Home module keeps the inventory of the home: the rooms, the things in them, what they cost, their serial numbers
and their warranties. It needs Hestia.Api (`/api/home`, the Home module of HestiaBackend).

| Page     | Path               | What it shows                                                            |
| -------- | ------------------ | ------------------------------------------------------------------------ |
| Home     | `/home`            | Maintenance, the inventory total, the rooms, a search, and the export    |
| Room     | `/home/rooms/<id>` | The items of a room by name; rename, move up or down, delete when empty  |
| New item | `/home/items/new`  | All the details of a new item (Add, a room, and a transaction open it)   |
| Item     | `/home/items/<id>` | Details (edit), warranty state, documents, purchase, maintenance, delete |

- **Home page.** "Maintenance" lists the open repeated tasks that link to an item (`Home.Item`), soonest first, with
  the days left; a checkbox marks one done, as on the Tasks page. "Inventory" shows the item count and the total
  value, and how many warranties end in the next 30 days (a link to the list of them). The rooms show as tiles with
  their item count and value; "No room" collects the items without a room (`/home/rooms/none`). The search covers all
  items (names, brands, models, serial numbers, categories, notes, tags) and is in the address (`/home?q=tv`), as is
  the warranty filter (`/home?warranty=expiring`). "Export list for insurance" downloads the CSV
  (`GET /api/home/items/export.csv`, one row per item).
- **Days.** The Home page uses the day of the server (`date` of `GET /api/home/summary`). The room and item pages use
  the day of the browser for the warranty state.
- **Item.** The warranty state is "Under warranty until …", "Ends in N days" (30 days or fewer), "Ends today", or
  "Ended …". Prices are for one item; the value of a row is the value now (else the price) times the quantity.
- **Links of an item.** Documents (from either side of the link): a document with an image shows as a photo
  (`?inline=true`). "Add receipt or photo" opens `/documents/new?homeItemId=<id>`: after the upload, the document links
  to the item (`Home.Item`) and the page goes back to it. "Link a document" uses the document picker. "Link the
  purchase" uses the transaction picker; when the item has no price or no purchase day, they come from the transaction
  (the amount without its sign). The purchase opens in Money (`transactionLink(id)`). "Add maintenance" opens
  `/tasks/new?homeItemId=<id>`: a task that repeats every month after each done, with the link. Unlink removes the
  link from the side that has it.
- **From other modules.** The edit dialog of a transaction (Money › Transactions) has a "Home inventory" section: the
  items that link to it, and "Add to inventory", which opens a new item with the description, the amount and the day
  of the transaction, and the link. The document page and the task page have a "Home items" section
  (`GET /api/home/items/by-link`) with "Link to item".
- **Today.** The warranty alert ("The warranty of … ends on …") links to `/home/items/<id>`.
- A read-only user can only read: no add, edit, delete, link, unlink, room changes or done. The export still works.

The models are in `core/models/outputs/home-output-dto.ts` and `core/models/inputs/home-input-dto.ts`, written by
hand from the HestiaBackend contracts (`HomeDtos.cs`). The pages are in `features/home/`.

## People

The People module is a small personal CRM: the people the user cares about, when the user last talked to them, a
reach-out reminder, birthdays, gift ideas, and things lent or borrowed. It needs Hestia.Api (`/api/people`, the People
module of HestiaBackend).

| Page       | Path           | What it shows                                                                    |
| ---------- | -------------- | -------------------------------------------------------------------------------- |
| People     | `/people`      | Reach out, upcoming birthdays, lent and borrowed, all people with groups, search |
| New person | `/people/new`  | Name, nickname, relationship, groups, birthday, email, phone, reminder, notes    |
| Person     | `/people/<id>` | The strip, quick actions, gift ideas, open loans, history, links, edit, delete   |

- **People page.** "Reach out" lists the people with an overdue reminder ("Last contact 6 weeks ago"), most overdue
  first. "Upcoming birthdays" lists the next 30 days with the new age and the open gift ideas. "Lent and borrowed"
  lists the open loans of everybody. All people are by name, with the last contact; the group chips and the search
  are in the address (`/people?group=family&q=ana`). The page uses the day of the server (`date` of the summary).
- **Person.** The strip shows the birthday, the last contact, and the reminder. "Log contact" (kind, day, note; no day
  is today), "Gift idea" (title, price, occasion), and "Lend item" (lent or borrowed, due day) open a form under the
  buttons. A gift idea's checkbox marks it as given today (unchecked: an idea again). An open loan has "Got it back" (or
  "Gave it back"). The history has the contacts and the loans, newest first; a contact can be deleted. Links (documents,
  tasks, home items, transactions) open their page and can be removed.
- **Today.** The People alerts (reach out, birthday, overdue loan) link to `/people/<id>`.
- A read-only user can only read: no add, edit, delete, log, gift, loan, or unlink.

The models are in `core/models/outputs/people-output-dto.ts` and `core/models/inputs/people-input-dto.ts`, written by
hand from the HestiaBackend contracts (`PeopleDtos.cs`). The pages are in `features/people/`.

## Timeline

The Timeline (T16) shows what happened in all modules, day by day, newest first. It needs Hestia.Api
(`GET /api/timeline`); each module gives its own entries (the server keeps no copy).

- **Days.** "Today · Sat Oct 10", "Yesterday · Fri Oct 9", then the other days. Only the days with entries show. An
  entry has the icon and the colour of its module, a title, the time (when it has one) and a second line, and the amount
  of a Money entry. A tap opens its page (a transaction, a document, a task, an item, a person, the journal day, or the
  month review).
- **Filters.** The chips (All, Money, Documents, Tasks, Home, People, Journal) are in the address
  (`/timeline?module=Money`).
- **Earlier.** The first page has 14 days; "Show earlier" adds the 14 days before.
- **Problems.** A module that could not load is named at the top, with "Try again"; the other modules still show.
- After a change in any module (data changes), the first page loads again.

The models are in `core/models/outputs/timeline-output-dto.ts`. The page is in `features/timeline/`.

## Inbox

The Inbox (T18) keeps quick notes to sort later. It needs Hestia.Api (`/api/inbox`).

- **Quick note.** A note goes to the Inbox, or at once to a task (the first line is the title, the rest the notes) or
  to today's journal entry (as a new paragraph). The "Quick note" of Add opens this page. Photos and scans go to
  Documents, as before.
- **To sort.** Each note has "To task" and "Done", and a "More" menu with "To journal", "Edit" and "Delete" (asks
  first). "To task" and "To journal" add the task or the journal text, then mark the note sorted.
- **Sorted** (`/inbox?view=sorted`): the sorted notes, last sorted first, with where they went and "Undo".
- **Today.** The Inbox tile (`inbox.open`) counts the notes to sort and links here.
- A read-only user can only read.

The models are in `core/models/outputs/inbox-output-dto.ts`; the page and `NoteSender` are in `features/inbox/`.

## Search

Search (T17) is one search across all modules. It needs Hestia.Api (`GET /api/search`); each module searches its own
data with the same rules as its own list (full-text for documents and the journal).

- Type at least 2 characters; the search starts after a pause, and the text is in the address (`/search?q=dishwasher`).
- The best hits of each module show in sections (Transactions, Documents, Tasks, Items, People, Journal), with "9
  results in 3 modules" at the top. A hit has its icon, its title, its day and second line, and the amount of a
  transaction. A tap opens its page.
- "Show all 7" asks one module for more (`&module=Tasks`); "Search all modules" goes back.
- A module that could not search is named; the others show.

The models are in `core/models/outputs/search-output-dto.ts`. The page is in `features/search/`.

## Journal

The Journal module (T21) keeps one entry per day. It needs Hestia.Api (`/api/journal`, the Journal module of
HestiaBackend).

| Page    | Path                          | What it shows                                                                  |
| ------- | ----------------------------- | ------------------------------------------------------------------------------ |
| Journal | `/journal`, `?day=2026-10-08` | The streak, the week, the entry of one day, "On this day", all entries, search |

- **The day.** The editor shows today, or the day in the address (a day after today, or not a real day, shows today).
  A day of the week strip, an "On this day" card, or an entry of the list opens that day. "Back to today" goes back.
- **Write.** "Save" writes the whole text of the day (it is off until the text changes). "Delete" asks first. After a
  change, every page loads again (data changes), so the streak, the week, and the list are new.
- **On this day.** For today only: the same day in earlier years, the latest first ("Oct 10, 2025 · 1 year ago").
- **Entries.** The newest 50, with the search in the address (`/journal?q=river`, full-text on the server).
- **Today.** The Journal tile (`journal.streak`) shows the streak and links to `/journal`.
- A read-only user can only read: the text cannot change, and there is no Save or Delete.

The models are in `core/models/outputs/journal-output-dto.ts`, written by hand from the HestiaBackend contracts
(`JournalDtos.cs`). The page is in `features/journal/`.

## Accounts and flows

Statements are imported into an **account** (`/money/accounts`): a name, a type (chequing, savings, credit card or
investment) and its statement format, which the import reads:

- CIBC CSV;
- EQ Bank CSV (the export of a savings account and its sub-accounts);
- Neo Financial CSV or PDF;
- Wealthsimple PDF;
- none, for an account kept by hand.

Several files can be imported at once, each into its account. When a file doesn't look like it belongs to the chosen
account (a credit card export into a chequing account, or rows already stored on another account), the import asks
before going ahead ("Import anyway").

Savings and investment accounts can be a registered plan (TFSA, RRSP or FHSA). The year's contribution room you enter
is then counted down by the deposits; transfers straight from another plan use none. Only an account that never had
transactions can be deleted.

Every transaction also has a **flow**, what it counts as in the reports: spending, refund, income,
transfer (between your own accounts, like a card payment) or ignored. Without a matching flow rule,
money out is spending, money in is income on chequing and a refund on a credit card, and everything on
a savings account is a transfer. Flow rules (the Rules page's "Money in and transfers" tab) override
that by keyword; the longest matching keyword wins. A flow or category picked by hand on a transaction
is kept when the rules are re-applied ("Apply rules").

The Accounts page also lists the **transfers with no other side**: a transfer with no row of the same amount, the other
way, on another account, within 5 days. A statement is missing, or the row is no transfer. A row that fits but counts
as something else (a card payment counted as a refund, say) shows as a possible match, with "Make it a transfer". "OK"
marks a transfer whose other side is not in Hestia (money to an account you don't track), so it isn't listed again.
The net worth needs no pairing: each account's balance moves on its own.

## Charts

The charts share one look (`shared/charts/chart-theme.ts`):

- thin bars, rounded at the end that shows the value;
- a gap of the surface's colour between stacked segments;
- hairline grid lines with compact axis ticks;
- light and dark themes.

The income and spending series take the first slots of a colour-blind-checked categorical palette, with each mode
stepped for its surface; categories keep the colour they were given. The transactions breakdown draws the running total
in a chart of its own below the bars, not on a second axis. `shared/charts/chart-helper.ts` builds the dashboard's
charts.

Categories come from the API (`/api/Categories`): pages load the list and pass it to their forms, and
transactions, rules, budgets and reports carry each category's name and colour, so nothing is looked up.

## Getting started

Requires Node 24 (or 22.22.3+) and the backend, [HestiaBackend](https://github.com/guibilar/HestiaBackend):

```bash
npm ci
npm start                # Hestia.Api on http://localhost:5097
```

It opens the app on `http://localhost:4200`. `npm run start:hestia` is the same as `npm start`.

The app calls a relative `/api`. During development, `ng serve` forwards it to the backend with a proxy file:

| Command     | Proxy file                                         | Target                  |
| ----------- | -------------------------------------------------- | ----------------------- |
| `npm start` | [`proxy.conf.hestia.json`](proxy.conf.hestia.json) | `http://localhost:5097` |

Hestia.Api signs you in and has all modules, Money included (the finance backend is now a module of the host).
If your backend runs on a different address, change the target in the proxy file.

## Signing in

Every page except `/login` needs a signed-in user. The API keeps the session in an HttpOnly cookie,
so the app never handles a token: it asks `GET /api/Auth/me` who is signed in, and any other 401 from
the API sends you back to `/login` (returning to the same page afterwards). This relies on the app and
the API sharing an origin, which the dev proxy and the nginx proxy both provide. Against a local API in
Development, sign in as `dev` / `development-only`.

The answer of `me` (and of the sign-in) has a `scope`: `full` or `read-only` (T60). `AuthService.canWrite()` is false
for `read-only`, and the pages hide or disable their write actions: Add, Documents, the Documents section of a
transaction, Tasks, Home (the export still works), "Import statements" in Money, and "Add transaction" and "Apply rules" on
Transactions, the buttons of Subscriptions, and "Test push notification". A missing `scope` (an older Hestia.Api) counts as `full`. Tests sign in as a read-only user with
`testing/test-auth.ts`.

**The account menu** (the "…" button next to the user name) has "Change password", "Test push notification" (`POST
/api/alerts/push/test`: the server sends one notification to its ntfy topic, or says why it could not), "Sign out
other devices" and "Sign out".

**Calendar feed.** "Subscribe" on the Calendar page shows the address of the feed (`/api/calendar/feed.ics?token=…`)
for another calendar app. The app never sees the feed token: the user puts the server's `HESTIA_FEED_TOKEN` in place of
`YOUR_FEED_TOKEN`.

## Scripts

| Command                | What it does                                    |
| ---------------------- | ----------------------------------------------- |
| `npm start`            | Dev server, `/api` to Hestia.Api (port 5097)    |
| `npm run start:hestia` | The same as `npm start`                         |
| `npm run build`        | Production build into `dist/`                   |
| `npm test`             | Unit tests (Vitest in Chromium, watch mode)     |
| `npm run test:ci`      | Unit tests once, headless Chromium              |
| `npm run lint`         | ESLint (angular-eslint) for TypeScript and HTML |
| `npm run format`       | Format with Prettier                            |
| `npm run format:check` | Check formatting (used in CI)                   |

CI (`.github/workflows/ci.yml`) runs lint, format check, tests and build on every PR.

### CI artifacts

Artifacts count against the storage quota of the GitHub account. When the quota is full, every upload fails.
CI uploads one artifact only: `test-failure-screenshots`, when the unit tests fail. It keeps 7 days.
A failed upload does not hide the test result. The step **Warn about a failed upload** writes a warning
annotation (`Artifact upload failed`). The usual cause is a full quota: delete old artifacts in the
**Actions** tab. Each new upload step must set `retention-days` and `continue-on-error: true`, with a warning step.

### Test results as annotations

`npm run test:ci` uses the `ci` configuration of the `test` target (`angular.json`). It writes a JUnit
report to `test-results/junit.xml`, in addition to the normal console output. After the test step, CI
runs `scripts/test-annotations.py` (Python standard library only). It writes these annotations on the run:

- one notice with the totals, for example `Unit tests: totals` — `460 passed, 0 failed, 0 skipped. Test files: 70.`;
- one error for each failed test: the file and the test name in the title, then the first six lines of
  the message. GitHub shows at most 10 errors in a step, so after 9 failed tests one more error gives the
  count of the others;
- a warning if the report is missing (for example, the test build failed).

The step also runs when the tests fail. It does not run when an earlier step failed. To read the
annotations without the log:

```bash
gh api repos/guibilar/HestiaFrontend/commits/<sha>/check-runs --jq '.check_runs[] | {name, id}'
gh api repos/guibilar/HestiaFrontend/check-runs/<id>/annotations
```

Locally: `npm run test:ci`, then `python3 scripts/test-annotations.py`.

The tests run in a real browser (Vitest browser mode through Playwright), because some of them need
layout and focus behaviour that a simulated DOM doesn't have. Before the first run, download the
browser once: `npx playwright install chromium-headless-shell` (add `chromium` for the visible browser
that `npm test` opens).

## The Hestia models and the OpenAPI document

The models of the Hestia modules in `src/app/core/models/outputs/` are written by hand (with comments). T50 keeps them
equal to the server:

- `openapi/hestia.json` is a pinned copy of HestiaBackend's `docs/openapi/hestia.json` (T48).
- `npm run openapi:generate` makes `src/app/core/models/generated/hestia-api.ts` from it (openapi-typescript), and
  `openapi/models-check.ts` (`scripts/openapi-models-check.py`): for each hand-written model with a schema of the same
  name, the model must have every field the server sends, with a type that fits, and no field that it does not send.
- CI runs `npm run openapi:check`: the generated files are current, and `tsc -p tsconfig.openapi.json` compiles the
  check. An error there names the line of the model in `openapi/models-check.ts`.
- After a server change: `npm run openapi:update` (downloads the document from HestiaBackend `main`, then generates),
  fix the models, and commit. CI warns when the pinned copy is older than `main`.

## Project structure

```
src/app/
  core/       api/ (repositories), models/, data/ (change notifications, the import panel), layout/ (the shell,
              sidebar and bottom bar), modules/ (the module registry and the main menu)
  shared/     ui/ (cards, modal, confirm dialog, toasts, tag picker, skeletons...), charts/ (theme, chart helper),
              utils/ (formatting, months, date presets, flows, problem details...)
  features/   today/, capture/, modules/, timeline/, search/               (lazy-loaded routes)
              documents/ (the Documents module: list, upload, detail, transaction and document pickers)
              tasks/ (the Tasks module: list, new task, task, the Tasks section of a document)
              home/ (the Home module: Home page, room, new item, item, the item picker, and the Home sections of a
              document, a task and a transaction)
              people/ (the People module: People page, new person, person)
              journal/ (the Journal module: one page), inbox/ (the Inbox: quick notes, and NoteSender)
              money/ (the Money routes, sub-menu and old-address redirects), and its pages: dashboard/,
              transactions/, budgets/, recurring/ (Subscriptions), net-worth/, review/, rules/, categories/, tags/,
              bank-accounts/ (Accounts)
              account/ is the signed-in user's own account (change password), not a bank account
```

Components are standalone, OnPush and signal-based; the app runs zoneless.
Styling is Bootstrap 5 only: `src/styles.scss` imports just the Bootstrap modules in use, and drops the utility groups
no template uses, so add a module or utility group there before using its classes.

## Docker, with HTTPS through Tailscale

The app is served at **`https://<TS_HOSTNAME>.<your-tailnet>.ts.net`** to the devices on your tailnet,
with a certificate Tailscale issues and renews. Nothing is opened on the router or published on the LAN:
a `tailscale` container joins your tailnet as its own machine and forwards HTTPS to nginx
(`tailscale/serve.json`), and nginx reaches the API over the private `hestia` Docker network.

One-time setup:

1. In the [Tailscale admin console](https://login.tailscale.com/admin/dns), turn on **MagicDNS** and
   **HTTPS Certificates**.
2. Under **Settings → Keys**, generate an **auth key** (a one-off key is enough).
3. Start the backend project first (it creates the `hestia` network): `docker compose up -d --build`
   in HestiaBackend.
4. Here: `cp .env.example .env`, put the key in `TS_AUTHKEY` (and pick `TS_HOSTNAME`, default `finance`),
   then `docker compose up -d --build`.
5. On the admin console's **Machines** page, open the new machine's menu and choose **Disable key
   expiry**; otherwise it must be logged in again after 180 days.

Then open `https://finance.<your-tailnet>.ts.net` from any device with Tailscale signed in to your tailnet
(the first visit can take a few seconds while the certificate is issued). On the server itself nginx is
also on `http://localhost:5095`. Troubleshooting: `docker compose logs tailscale` and
`docker compose exec tailscale tailscale serve status`. Container logs are capped at 3 files of 10 MB
per service.

`docker/smoke-test.sh [base-url]` checks a running container: security headers, HSTS only over HTTPS,
SPA routing, and the upload limits: a 2 MB statement gets past nginx and a 7 MB one does not; a 20 MB document gets
past nginx and a 101 MB one does not. CI builds the image and runs it on every change.

The image is `nginxinc/nginx-unprivileged:stable-alpine`: nginx runs as uid 101, not root, on the
stable branch. The tag moves with each stable release, so rebuild now and then with
`docker compose build --pull && docker compose up -d` to pick up nginx and Alpine fixes.

nginx serves the app and proxies `/api/` to `API_UPSTREAM` (default `http://hestia-api:8080`,
the API container of HestiaBackend on the `hestia` network). It passes on Tailscale's `X-Forwarded-Proto: https`, so the
API marks the session cookie `Secure`, and sends HSTS on HTTPS requests.

The API is the Hestia host, [HestiaBackend](https://github.com/guibilar/HestiaBackend) (`hestia-api`). It has all
modules; the finance backend (PersonalFinanceInsightsBackend) moved into it as the Finance module. Check the host with
`curl http://localhost:5097/health/ready`.

nginx also:

- accepts uploads up to 6 MB on `/api/` (a 5 MB statement plus the form envelope; nginx's default is 1 MB), and up to
  100 MB on `/api/documents` (the Documents limit), with 5-minute timeouts for a slow upload;
- sends security headers on every response (`docker/security-headers.conf`): a Content-Security-Policy that
  only allows this origin's scripts, no framing, `nosniff`, a same-origin referrer policy;
- lets this site frame the files of documents (`/api/documents/{id}/files/{fileId}`, `docker/security-headers-files.conf`:
  `X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`), for the PDF preview on the document page (T62); every
  other response keeps `DENY`;
- hides its version, and caches hashed bundles for a year while `index.html`, `theme.js` and the favicon
  are revalidated.

Because of the policy there is no inline script: the early theme switch lives in `public/theme.js`, and
critical-CSS inlining is off in `angular.json` (its `onload` handler would be blocked).
