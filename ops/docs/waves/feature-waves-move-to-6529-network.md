# Waves Move to the 6529 Network

## Overview

Votes, entries, polls, wave REP, and wave and decision settings move
from 6529.io's database to the 6529 Network. 6529.io stops taking changes to
them at the freeze, and the 6529 Network takes them at the switch-on. Chat
keeps working throughout, but from the switch-on, unsigned chat writes in a
wave that moved are refused. Posts, replies, edits and deletions of chat posts
without a poll, reactions and direct messages are not paused. In a wave that
moved, 6529.io's API refuses those writes when they carry no device signature:
proxy sessions, browsers without signed posts and scripts that post through
the API get HTTP 403
`DEVICE_SIGNATURE_REQUIRED` (see
[Signed Posts](drop-actions/feature-signed-messages.md#waves-on-the-6529-network)).

Two build settings name the instants: `NEXT_PUBLIC_WAVES_FREEZE_AT` (the
freeze) and `NEXT_PUBLIC_WAVES_SWITCH_ON_AT` (the switch-on), each a UTC
instant ending in `Z`, such as `YYYY-MM-DDT00:00:00Z`. Unless both are set and
the switch-on comes after the freeze, nothing below applies: the site shows no
notice and pauses nothing.

### Waves That Stay

Members-only waves, waves behind a hidden or private group, their
decisions, and direct messages stay on 6529.io. 6529.io's API marks each
wave, a drop's wave and each decision with `stays_on_site`. Inside a wave
marked `true`, the notice doesn't show and
nothing on this page pauses; its votes, entries, polls, wave REP and settings
keep going to 6529.io's API, which keeps taking them. A wave whose object
doesn't carry the field is treated the same way, so nothing pauses or
announces a move the wave may not make. The waves list and the create-wave
flow, which have no single wave, keep the notice, and creating a wave stays
paused from the freeze.

A drop's own page (opened from a wave, notifications or an identity page)
takes its wave's part from the wave object, else from the drop's decision,
whose `stays_on_site` is its wave's. When neither says, from the freeze, the
page reads the wave before a vote, poll ballot, wave REP change, entry or
withdrawal goes anywhere. While the wave is being read, these are refused
before anything is signed, in a wave that stays too, and in builds without
the 6529 Network flows: This site is still checking whether this wave moved
to the 6529 Network, so nothing was sent. Try again in a moment. If the wave
can't be read, or doesn't say: This site couldn't check whether this wave
moved to the 6529 Network, so nothing was sent. Reload the page and try
again. Until the wave answers, the page doesn't take the wave as staying for
its other paused writes either, and its controls keep their plain names
(Delete Drop, not Withdraw Entry). Parts of the page nested inside it, such
as quoted drops, follow its check. Other surfaces (bookmarks, notification
lists, an identity page's wave list) don't read the wave yet and keep the
staying default.

A drop the v2 API types as a chat post but references as a decision entry
(`competition_entry`) is an entry before its decision is read, and stays one
if that read fails. In its wave and on its own page, its delete is a
withdrawal or is refused as above, never 6529.io's delete. Once its wave
moves, 6529.io's own edit is closed for it on every route. The edit menu
doesn't offer it, and the composer's up-arrow edit skips it. A curation's
Edit post link says: An entry can't be edited on this site in a wave that
moves to the 6529 Network. Its author edits it on the 6529 Network instead,
from the entry's own page (Entries, below). The other surfaces above keep
the staying default for it too.

The browser's request guard follows the same rule: it refuses a write only
for a wave a page has read as moving, and a new wave.

## Location in the Site

- The notice: a wave's view (`/waves/{waveId}`, not direct messages, its
  decision pages included), the waves list on the web with no wave selected,
  and the create-wave flow. The viewer can hide it; it shows again when it says
  something new (the next phase, or new wording).
- Paused controls: vote buttons and forms, quick vote, My Votes, submission
  buttons and forms, the composer's drop mode and poll button, poll ballots,
  the Wave REP dialog, wave name, picture, access groups, chat settings and
  custom rules, wave deletion, new waves and subwaves, and decision creation,
  editing, access and actions.

## The Notice

The notice takes its weekdays, days and times from the two settings, in UTC.
It says:

| When                             | What it says                                                                                                                                                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Before the freeze                | Votes, entries and wave settings move to the 6529 Network. From [freeze weekday] [freeze time] UTC you can't change them until [switch-on weekday] [switch-on time] UTC. Chat keeps working.                                                                                     |
| From the freeze to the switch-on | Votes, entries and wave settings are moving to the 6529 Network. You can't change them until [switch-on weekday] [switch-on time] UTC. Chat keeps working.                                                                                                                       |
| After the switch-on              | Votes, entries and wave settings moved to the 6529 Network on [switch-on weekday] [switch-on day] [switch-on month]. You can't change them on this site yet. Chat keeps working. Waves and decisions made outside 6529.io show here once their documents reach the 6529 Network. |

Times are shown in UTC. The notice changes at the freeze and at the switch-on
while the page stays open. Hiding it is remembered in the browser until the
notice changes.

6529.io settles no result while waves are frozen. In a wave whose result falls
due then (the Main Stage's, for one), the notice adds, from the time it is due:
"The result due [result weekday] [result time] UTC is counted on the 6529
Network after [switch-on weekday] [switch-on time] UTC." Until the switch-on
the wave's leaderboard keeps its standings and its countdown moves on to the
next result.

## What Is Paused From the Freeze

Paused controls are hidden, or disabled with the paused line:
`Paused for the move to the 6529 Network.`

- Votes: the `Vote` button is disabled with the paused line. Vote forms, My
  Votes and quick vote do not take changes. Current votes and leaderboards
  stay visible.
- Entries: submission buttons show `Submissions Paused` or the paused line.
  The composer opens for chat, and for someone who can only submit it says
  submissions are paused; it does not switch to drop mode. A drop already
  drafted is refused when sent, not posted as chat, and an entry the sender
  already showed in the feed is taken back. Submission forms do not send;
  entries can't be withdrawn.
- Polls: ballots show results only, with the paused line; new polls can't be
  added to a post, and a post with a poll already drafted is refused when
  sent. A post with a poll can't be edited or deleted; anyone who could edit
  or delete it sees why under the poll.
- Wave REP: the dialog shows the current allocation; Save and Remove are off.
- Waves: name, picture, access groups, chat settings and custom rules have no
  edit control; deletion is hidden; setting the pinned drop is closed; New
  subwave stays in the menu and says new waves aren't open yet; the
  create-wave flow says the same and does not go past its first step.
- Entries: an entry can't be edited, and its link previews can't be shown
  or hidden.
- Decisions: no new decision (the new-decision page shows the paused line);
  drafts, settings, access, pause, resume, publish, archive and clone are not
  offered.
- Any of these requests sent anyway is stopped in the browser with the paused
  line. The 6529.io API's own freeze decides what it accepts.
- The API's freeze (6529seize-backend #2553) also refuses replacing a group
  that a wave, a decision or a curation uses. The site leaves that control
  on, so the API's message shows. Editing an entry is closed on the site; see
  Entries above.

Ratings of chat posts, curations, pins, boosts, bookmarks, mutes,
notification settings, meme collaborations, direct-message deletion,
and groups no wave, decision or curation uses (direct-message preferences,
network filters) are not affected.

## After the Switch-On

In builds with `NEXT_PUBLIC_FEATURE_CHAIN_WAVES` set to `true` and a chain
gateway (`NEXT_PUBLIC_CHAIN_GATEWAY_URL`), votes, poll ballots, wave REP and
entries open again at the switch-on and go to the 6529 Network.

Votes, poll ballots and wave REP:

- Every vote control (the vote dialog, My Votes and its reset, quick vote,
  decision vote forms) sends `VOTE_SET`; a poll ballot sends
  `POLL_BALLOT_SET`; the Wave REP dialog sends `RATING_SET` with the wave as
  its target. Each needs no 6529.io sign-in.
- Each is signed by this browser's key when that key's grant lists the
  operation, and otherwise by the connected wallet, one prompt each. The key
  comes from the identity page:
  `Enable chain actions on this browser`. A key enabled before the switch-on
  can't sign votes; the identity page then offers
  `Add votes to this browser`, one wallet signature for a new 30-day key.
- The key signs a change on its own only when its fee is at most 20 times
  what the change costs at the 6529 Network's lowest fees. Above that, a
  toast says the fee and the wallet signs the change instead.
- A completed block can change the totals on an open leaderboard or poll
  before the block is final. If the network replaces the block, the page
  reads the totals again. Voter names can appear later, when 6529.io links
  the votes to profiles.
- When you create a wave, the form shows its network ID while 6529.io
  prepares the listing. A receipt alone does not open the wave or grant
  access to its contents.
- A wallet with no identity on the 6529 Network, or an entry, wave or poll the
  network doesn't hold, gets a message saying so; nothing is sent. Once the
  identity page takes changes, the no-identity message links to it.

The connected wallet signs entries. The browser key cannot sign them.

- Look for **In a block · awaiting listing** in the wave or on the leaderboard.
  You can preview a submission there if the site can share it with you.
  The count covers only the previews you see. Public rankings can show each
  entry’s score and vote weight for that block. Vote weight is the total of
  positive and negative votes. The preview has no rank. The site hides anonymous
  submissions and previews you don’t have permission to read.
- If the network replaces the block, the submission may disappear. When
  6529.io lists the entry, the regular drop replaces the preview. Open the
  drop to vote or reply. Wait for confirmation before submitting again.

- A submission (the composer's drop mode, the Memes submission form, a
  decision's entry form) keeps its consent signature step, then stores the
  entry's manifest in the 6529 Network's document store and sends
  `SUBMISSION_CREATE`. A resubmission sends the new entry first, then
  withdraws the old one; while the new entry isn't final, the original
  stays.
- Before any prompt, the page reads the decision on the network: an author
  outside its submit group, or at its limit of entries in the running, gets
  a message saying so and nothing is sent. A declined wallet prompt, or a
  refusal before anything was sent, leaves the entry in the composer.
- The entry form opens where 6529.io's API offers it (`permissions.submit`),
  for a decision made on the 6529 Network as for an imported one. When the
  two disagree, the network's check above refuses before any prompt, and an
  entry 6529.io doesn't offer can't be made from this site until its API
  catches up.
- An author's delete of their own entry withdraws it (`SUBMISSION_WITHDRAW`),
  from the drop menu, the mobile menu and the entry's own page alike. On the
  entry's page the button says `Withdraw Entry` once the page knows the wave
  moved. The network takes a withdrawal only of an active entry, from its
  author, while no result is pending. The withdrawal isn't offered for a
  winner or for an entry the page's decision lookup says was withdrawn or
  disqualified. Where the page doesn't know the entry's state yet, the
  network's own record is read before any wallet prompt, and a withdrawal
  it wouldn't take is refused there with a plain line; nothing is signed.
- From rule version 17, the author edits an active entry in its first 15
  minutes with `SUBMISSION_EDIT`: `Edit` on the entry's own page opens its
  form. The page offers `Edit` only on the author's own entry made on the
  6529 Network, while it is in the running and inside its 15 minutes. An
  entry brought over from 6529.io never shows it. Before any wallet prompt,
  saving reads the entry and its decision on the network again. If the entry
  has left the running or its 15 minutes are over, the form says so and
  nothing is signed.
  The new version takes the entry's place, keeps its first submission time
  and starts with no votes; its voters get those votes back the next time
  they vote in that decision.
  No validator release runs `SUBMISSION_EDIT` yet, so
  `SUBMISSION_EDIT_ON_CHAIN` (`lib/chain-waves/entryEditRelease.ts`) is false
  and the page offers no `Edit`. It turns true in the change that follows a
  validator release that runs it.
- A wallet with no identity on the 6529 Network gets a message saying so, and
  nothing is sent. Once the identity page takes changes, the message links to
  it.

Wave settings that live in the wave's document on the 6529 Network, signed by
the connected wallet (never by the browser key) with `WAVE_POLICY_REPLACE`:

- The wave's name (from the header), and chat links, slow mode, replies (who
  may reply and where replies show) and Admins can delete posts, in the
  wave's Configuration panel.
- On the 6529 Network a wave's managers can change it: its controller, anyone
  holding its admin role, and the members of its admin group unless that group
  admits everyone. The editors open for the controller and the admin group's
  members (this site doesn't read admin roles, so someone holding only that
  role finds them closed). 6529.io's own admin list doesn't decide it in a
  moved wave. Someone 6529.io lists as an admin whom the network doesn't let
  sign sees a line about it under Access. The line lists these managers and
  says this site opens the editors for the controller and the admin group's
  members. If the network can't confirm who the managers are, the line says
  so and asks them to try again later.
- Before any prompt the page reads the wave and its document on the network,
  checks the document against the wave's CID, and checks both against
  6529.io's own wave: for a wave imported from 6529.io, the document must be
  this wave's (its `legacy_id` is the wave's 6529.io id); for every wave, the
  view, chat and admin groups must be the ones 6529.io names (the chat group
  only while chat is on): open where 6529.io has none, and otherwise the
  group whose 6529 Network id the page derives from 6529.io's group id (an
  imported group's id carries its import id; a group made on the network is
  listed under its chain id), not pinned to a group version, which 6529.io
  doesn't have. On a mismatch it says the two records don't
  match and signs nothing. It keeps every other field of
  the document as it is, stores the new document in the network's document
  store and reads the wave again. If another change landed in between, it
  stops and says so; nothing is signed. The groups and the document's other
  fields are signed as the 6529 Network gateway reports them. These checks
  catch a group that isn't the one 6529.io names (open, set, another group,
  or a pinned one), and, for a wave imported from 6529.io, another wave's
  document. Still signed as reported: a made-up document with the right
  `legacy_id`, the document of a wave made on the network (it has no 6529.io
  id to check), and the chat group of a wave whose chat is off (6529.io has
  no row of it).
- Slow mode turned off is written into the document as null, never left
  out, so it also turns off a slow mode the document doesn't hold, such as
  one a wave had on 6529.io before it moved.
- One settings change per wave at a time: while one is on its way, another
  row's save says to wait. A change that was sent but isn't in a block when
  the wait ends holds the wave for five more minutes.
- The wallet signs the change, which costs a fee in $fake6529. Once a block
  holds it, a toast says: Saved on the 6529 Network. 6529.io shows the change
  once it has copied it. The panel shows the new value after 6529.io's mirror
  copies the wave from the network.
- Under Access, the controller and members of the admin group can change
  who can view and who can chat. Only the controller can change the admin
  group. Acting as a proxy does not grant signing rights. Turning chat on
  or off and changing the picture remain unavailable here.

A decision's pauses and its archive, signed by the connected wallet (never
by the browser key), from the decision's Settings:

- `Pause history` lists the pauses the 6529 Network holds for the decision,
  to anyone who can view it. 6529.io doesn't copy pauses made on the
  network, so the page reads them there, and the paused line on the decision
  follows them. A pause there keeps a reason code and no words. A pause the
  move brought over shows the reason written on 6529.io, found by its start
  and its end, and a pause made on the network shows `No reason recorded.`
- A wave manager, as the network reads the connected wallet's identity, sees
  `Pause results` on a published rank decision with result times. It sends
  `WAVE_PAUSE_SET` with no written reason. The pause starts 2 minutes after
  the page drafts it, and the transaction expires at that start: a block
  takes it before the pause starts, or none does. After a pause that no
  block took in time, the page offers no second one until that start has
  passed; a reload forgets this.
- While a pause holds results, `Resume results` sends `WAVE_PAUSE_REMOVE`,
  and results count again from that block. A pause that hasn't started
  shows `Cancel the pause`, which removes it. When the next result is less
  than an hour away, the resume's transaction expires a minute before it.
- The network refuses a pause or a resume in a block from a published
  decision's next result time until that result is counted, and still
  takes the fee. So a pause is offered and sent only when it starts at
  least a minute before the next result, and a resume only when it has at
  least a minute before its expiry. Otherwise the control says when the
  next result is counted, or that a result is being counted. An ended or
  archived decision has no result time, so its `Resume results` and
  `Cancel the pause` wait only while a result is being counted.
- `Archive` sends `DECISION_ARCHIVE`. A wave manager can archive a draft, but
  a published or ended decision needs the wave's controller. The dialog
  keeps its type-the-name confirmation. The network takes an archive while
  a result is due, and still counts that result.
- A draft in a moved wave, one the import brought over included, opens on
  its own page with `Open the decision (step 2 of 2)`. A wave manager also
  sees `Archive` above it.
- Before the wallet prompt, the page reads the decision, its pauses and the
  wallet's rights on the network. A wallet that doesn't manage the wave, a
  result being counted, a pause that already runs until resumed, or 16
  pauses not ended gets a line saying so, and nothing is signed. In a
  compatible version of 6529 Desktop, your browser wallet signs these changes.
- A refusal in a block that only becomes final after the dialog has closed
  shows as `Your pause: Failed` or, for a resume or an archive,
  `Your decision change: Failed`, with the same reasons.

Disqualifying an entry, signed by the connected wallet (never by the browser
key), from the drop menu and the mobile menu:

- A wave manager or moderator, as the 6529 Network reads the connected
  wallet's identity, sees `Disqualify` on someone else's entry in the
  running. A gateway that doesn't say who moderates still says who manages,
  and a manager can disqualify. The item isn't offered for a winner, for the
  viewer's own entry, which its author withdraws instead, or for an entry
  the page's decision lookup says was withdrawn or disqualified.
- The dialog asks for a reason of up to 500 characters. The page stores the
  reason document in the 6529 Network's document store, then sends
  `MODERATION_DECIDE` with action 1 (disqualify), the wave's policy version,
  the entry and its version, and a commitment to that document. The network
  keeps only the commitment, a fingerprint of the document, and not where
  the document is stored, so nothing on the network leads a reader to the
  reason. The page doesn't show the reason to anyone yet: not the entrant,
  and not the moderator once the dialog closes. A disqualification doesn't
  end: the entry can't win, and each voter gets their votes on it back with
  their next vote in the decision.
- Before the wallet prompt, the page reads the entry, its decision, its wave
  and the wallet's rights on the network. An entry no longer in the running,
  a result being counted, a closed wave, or a wallet that neither manages
  nor moderates the wave gets a line saying so, and nothing is signed. In
  6529 Desktop the browser page signs it, from the 6529 Desktop release
  whose table lists it; an earlier release says it doesn't work there yet.
- The network refuses a disqualification in a block from a published
  decision's next result time until that result is counted, and still takes
  the fee. Less than a minute before that time, the page refuses before
  anything is signed. Otherwise the draft expires at that time, or an hour
  after the page asks for it when that comes first. The page always sets
  this expiry itself, as it does for an entry edit, and a draft the gateway
  gives a later expiry isn't signed. A block holds a draft only before it
  expires, so every draft the page signs has at least a minute to land, and
  none can land after the result time. An ended decision counts no more
  results. An archived one counts at most the result that was due when it
  was archived, and the page refuses while it does, as above. So neither
  one's result time limits the expiry.
- Once a block holds it, a toast says `Entry disqualified.` and the wave's
  drops reload. The page doesn't remove the entry itself: it shows the entry
  as 6529.io's index lists it.

A direct link to a new public wave can show a read-only receipt before
6529.io lists the wave. The receipt shows the wave ID, version and latest
block the page checked. You can see a name or picture only if 6529.io has
cleared it for display. The description appears when the site lists the wave.

When you edit settings, the site keeps the published wave visible and shows
a version notice while it checks the update. If the network replaces a block,
the page checks again. It hides a withdrawn or unavailable receipt. Only the regular response from 6529.io can open
the wave, show the updated content or change access.

Making a wave or a subwave, signed by the connected wallet (never by the
browser key), from Create Wave and from New subwave:

- The form is the one 6529.io had, for chat waves. Its name, picture, first
  post (the wave's description), chat on or off, `Admins can delete posts`
  and custom rules go into a wave document. Links in chat are on. The page
  stores the document in the 6529 Network's document store, then sends
  `WAVE_CREATE` with its CID. The document is canonical JSON with only the
  keys the form set, never null, as 6529.io's mirror reads it.
- The wave uses groups already on the 6529 Network, each at its current
  version, or none. Who can see this wave is its read group; who can post
  is its chat group while chat is on, and its admin group while chat is off;
  who manages it is its admin group. With no admin group, `Only me`, the
  identity that made the wave manages it alone. With chat off, the wave
  needs an admin group. With none, the post group would be the zero group,
  which the 6529 Network reads as anyone for posting. The network has no
  shared group for nobody yet, and the form can't make one. Create then
  says: To turn chat off, choose an admin group. Or keep chat on. Nothing
  is uploaded or signed.
  Use `Choose group` to search existing public Network groups. The form
  checks each saved selection again before signing. Restricting access on
  6529.io does not encrypt posts or hide the public wave document.
  A group the network doesn't
  have yet, or an admin group that lets everyone in, gets a line saying
  so, and nothing is uploaded or signed. In a subwave, an empty admin group
  takes the parent's, so there the line says to choose another group.
- The description holds text and media only. A title, mentions, NFT links,
  quoted posts or attachments get a line saying so before anything is
  uploaded.
- A subwave's parent must be on the 6529 Network, open, and managed there by
  the connected wallet's identity. A subwave can't have subwaves. Otherwise
  a line says so, and nothing is uploaded or signed. `New subwave` shows
  for a parent with no admin group of its own on 6529.io, since the network
  checks who manages it.
- First the page checks that the 6529 Network connection is ready, then
  everything above. Only then does it upload the picture and media to
  6529.io's storage, as before, store the document, and ask the wallet to
  sign. An upload 6529.io refuses shows its own reason, and nothing is
  signed. The review step's footer says: This wave is made on the 6529
  Network. Your wallet signs it, and it has a fee. While it works, the
  footer shows each stage: `Preparing…`, `Uploading…` when there is a
  picture or media, `Confirm in your wallet`, `Sending…`,
  `Done. Final in a few minutes.` and `Opening your wave…`. The last one
  shows while it asks 6529.io for the wave every 5 seconds, for up to 5
  minutes. The wave opens once 6529.io lists it. If it doesn't in that
  time, the form closes and a toast says: Your wave is made. 6529.io
  doesn't show it yet. Open it again in a few minutes. Its `Open it` opens
  the wave.
- A wave no block took in time keeps the form open with: Your new wave was
  sent to the 6529 Network but isn't in a block yet. Wait a few minutes
  before you try again. Where the build has the Transactions page, its
  `See it` opens the transaction's own page, which reads the network. Until
  the wave lands or can no longer land, the page refuses another new wave
  from that wallet the same way. Once a block holds it, the next Create
  says, as good news: Your last new wave is made, so nothing was signed.
  Open it, or press Create again to make another. It asks 6529.io once,
  for up to 5 seconds, whether it lists the wave. If not, it says instead:
  Your last new wave is made, so nothing was signed. 6529.io doesn't show
  it yet. Wait a few minutes, then open it again.
  The form stays open. Until the site lists the wave, Create checks again
  without asking for another signature. Once the site lists it, you can
  press Create again to make another. Reloading the tab clears this check.
- A refusal in a block after the form closed shows as
  `Your new wave: Failed`, naming a group the network doesn't have, an
  admin group that lets everyone in, or an identity that isn't active.
- In a compatible version of 6529 Desktop, your browser wallet signs a new
  wave or subwave. If the app cannot sign this request, the form tells you
  before sign-in. Update 6529 Desktop or open 6529.io in your browser.
- On [Profile Curation](../profiles/tabs/feature-curation-tab.md), your
  wallet signs once for a group containing your primary wallet and once
  for the public source Wave. Each request costs a fee. Return to the same
  browser to finish an interrupted setup with `Continue setup`.

Making a poll, signed by the connected wallet (never by the browser key),
from the composer's poll button. This needs a build with
`NEXT_PUBLIC_FEATURE_CHAIN_POLLS=true`, enabled for production after the API
can take messages naming such polls (`FEATURE_WAVES_CHAIN_POLLS`). The move
notice tells managers they can create polls from chat on 6529.io. The composer
explains the signature and fee before posting.

- A wave manager writes the question as the message and adds 2 to 32
  choices of up to 500 characters each. The manager picks one or many
  answers, whether 6529.io hides who answered, and whether only those who
  can post answer. The poll closes 10 minutes to 30 days ahead. Under
  the hide choice, the composer says: Answers are public on the 6529
  Network. This hides who answered on 6529.io only.
- On send, the page stores the poll document in the 6529 Network's document
  store. It holds the question, the choices, the author's identity, one or
  many answers, and hidden or shown. The page then sends `POLL_CREATE` with
  a commitment to that document, the number of choices, the most a ballot
  can pick, the closing time, a minimum TDH of 1 and the TDH day in force.
  The composer reads `Getting your poll ready.`,
  `Waiting for your wallet.`, then `Sending to the 6529 Network.`
- Before the message's media is uploaded, the page refuses a poll sent
  from 6529 Desktop, and choices or a closing time outside the network's
  bounds, with a line saying so. In 6529 Desktop the poll button says it
  doesn't work there yet. While the page is still checking whether the wave
  moved, or couldn't check, a poll is refused as every other change is.
- Before the wallet prompt, the page reads the wave, with its count of open
  polls, the wallet's rights and the TDH day in force. If the gateway omits
  the count and 50 full pages cannot establish it, signing stops. A closed wave, a
  wallet that doesn't manage the wave, a wave with 16 open polls, or a
  document over 256 KiB gets a line saying so, and nothing is signed. So
  does a poll sent in the 5 minutes before 00:00 UTC, when the next TDH day
  can begin. From 00:00 UTC until the network applies that day, the line is
  `The 6529 Network doesn't have today's TDH yet, so it can't take polls.
  Try again later.` The page can't know when the network applies the day.
  A network with no TDH day yet gets the same line. The day the poll names
  is the one the network has applied, never the page's clock.
- The draft expires within the hour, at the closing time, or at 00:00 UTC
  ending the TDH day the poll names, whichever is sooner. A block that ran
  the poll under the next TDH day would refuse it and keep its fee, and no
  block can take the draft after that 00:00. The network's rule that a poll
  closes at or after its draft's expiry also holds.
- Once a block holds the poll, the message posts through 6529.io's send
  queue without the poll, with two metadata rows naming it: `chain_poll`
  (the poll's id) and `chain_poll_document` (the document's CID). 6529.io
  shows the poll on the message once its block is final and the document's
  author wrote the message. No live update says so. A toast says it shows
  on the message the next time the wave loads. The wave's Polls tab loads
  again about 75 seconds after the block is final, and again at 150
  seconds. The message shows no poll until then. The composer keeps
  the draft and its reply until the poll is made. A poll sent that no
  block holds in time still posts its message. The poll shows on it if a
  block takes it later.
- While the page stays open, a poll is never made twice for one message. A
  message the queue refuses at once keeps the draft, and its next send
  posts the same poll's message, also from a composer opened again on the
  page. That send signs nothing, so the check before the upload lets it
  through even when the close is now under 10 minutes away. The poll is
  kept for the wallet that made it. 6529.io links a poll only to a message
  by its author, so after a switch to another wallet the same draft makes
  that wallet's own poll. A message 6529.io refuses later shows a toast
  whose Post again button posts the same message again, with no new poll
  and no new fee, unless the draft posted it first. It replaces the
  composer's own failure toast, and it says why when the safety check or a
  suspension refused the message. A reply to a message that is gone also
  gets the composer's `Reply not sent.` toast, and posts again without the
  reply, as its restored draft is. When the composer was empty and put
  that draft back, the toast has no Post again button. It says that
  sending the draft in the composer posts the same poll, which leaves one
  way to send it. A refusal in a block says its fee was charged, not that
  nothing was sent.

The notice then gives the switch-on day as the day the move happened. It
goes on: Your votes, poll ballots, wave REP, entries, wave names, access groups,
chat settings, admin post deletion and new waves go there from this site. Chat keeps working. Waves and
decisions made outside 6529.io show here once their documents reach the
6529 Network.

Chat polls and Decisions have separate workflows. Wave administrators start
a Decision from **Decisions → + Decision**. On the 6529 Network, publishing
creates the draft and then opens it in two steps. Participants submit entries
to that Decision. When a result is due, **Count the result** asks the network
to settle it. A chat poll neither opens nor settles a Decision.

Other wave settings and unsupported decision settings stay paused until
their own changes reach this site. A wave manager or
moderator disqualifies an entry instead of deleting it. New polls stay
paused until their flag is on, as above.

Where something can't be done here yet, the site says so at the control, in
a wave that moved:

- Until new polls go to the 6529 Network, the poll button stays and says:
  New polls aren't open yet. Polls made on the 6529 Network don't show on
  6529.io yet. The Polls tab says the second sentence too.
- From the freeze until the switch-on, creating a profile Curation, a Wave
  or a subwave says: New waves aren't open yet while waves move to the
  6529 Network.
- Delete my chat history says: In this wave, delete your posts one at a
  time. Each delete is signed by your device.
- Adding a drop to a curation says: Curations stay on 6529.io for now.
- A post with a poll can't be edited or deleted here from the freeze; anyone
  who could edit or delete it sees why under the poll. The pinned drop and an
  entry's link previews close with the wave settings.
- A group made on the 6529 Network that 6529.io hasn't read yet shows the
  name "Group" and the first 10 characters of its id, with the line: This
  group's name shows here once 6529.io has read it from the 6529 Network.
- A moderator who hides a post sees: Hiding a post here doesn't remove it
  from the 6529 Network's relays yet.
- A change 6529.io's API refuses because its wave moved (code
  WAVES_ON_CHAIN) shows: This wave moved to the 6529 Network, so this change
  can't be made on this site. A failed vote, poll ballot, wave REP change or
  delete shows it under its title with no "Please try again.", since trying
  again can't help. Other errors that name the 6529 Network show
  as written, never as a connection problem.

## Links by Chain ID

A wave on the 6529 Network has a chain id: `0x` and 64 hex digits. A wave
made on the 6529 Network uses its chain id as its wave id. For a wave that
moved from 6529.io, `/waves/{chainId}`, `/messages/{chainId}` and its decision
pages (`/waves/{chainId}/decisions`, with or without a decision) redirect to
the same page under the wave id, with the same query string. A direct message
goes to `/messages/{waveId}`, any other wave to `/waves/{waveId}`.

The redirect needs 6529.io's API to return the wave for its chain id. When it
doesn't, for example for a members-only wave the viewer can't read, the page
stays at the chain id.

## Changing the Dates

The instants are baked into each build. Postponing means changing both
settings in the build workflows, then building and deploying again before the
old freeze passes; removing them calls the move off. The 6529.io API reads its
own freeze setting, and the two must name the same instants.

## Rolling Out

The code ships first, with neither setting in the build workflows, so nothing
changes. The two settings go into the production and staging workflows in a
separate change. That change deploys together with the 6529.io API's own
freeze setting (6529seize-backend #2553), so the site and the API pause the
same writes at the same instant.

## Localization

The Waves team tracks the poll composer’s fee, public-ballot and count-check
messages under `wavesMove.*` with en-US fallback. The remaining poll creation
checks still return English sentences. Move those checks to reason codes
and map each one to a localized message in the poll sender.

The notice and the paused line are in en-US only. Other locales fall back to
en-US until `wavesMove.*` is added to their dictionaries. The same holds for
the entry page's lines: the write-check refusals
(`wavesMove.writeCheck.*`), the entry-edit refusal
(`wavesMove.entryEditLocked`), and the delete and withdrawal dialog, mobile
menu and toasts (`waves.drop.actions.deleteDrop`, `deletePost`,
`withdrawEntry` and `waves.drop.actions.delete.*`). The fallback debt is
recorded in `ops/workstreams/i18n-fallbacks/moved-wave-entry-actions.md`.
The `Disqualify` item and its dialog (`chainIdentity.waves.disqualify.*`)
are en-US only, like the rest of the `chainIdentity` namespace.
The moved wave's settings lines, refusals and toasts (`waves.chainSettings.*`,
in the `wave-chain-settings` namespace) are en-US only as well; that debt,
and the shared 6529 Network messages these toasts can still show in English,
is recorded in `ops/workstreams/i18n-fallbacks/moved-wave-settings.md`.

## Troubleshooting

- The notice is missing: the build does not set both instants, they are not UTC
  instants ending in `Z`, or the switch-on is not after the freeze.
- The notice shows the wrong state: the device clock decides the phase; check
  that it is correct.

## Related Pages

- [Waves Index](README.md)
- [Wave Participation Flow](flow-wave-participation.md)
