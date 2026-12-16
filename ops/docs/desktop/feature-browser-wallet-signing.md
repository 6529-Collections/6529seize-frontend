# Sign with your browser wallet in 6529 Desktop

Parent: [Desktop index](README.md)

## Overview

6529 Desktop cannot use browser extensions such as MetaMask or Rabby directly.
If you signed in with **Use a browser wallet**, 6529 Desktop sends the
signatures it needs to your web browser, where your browser wallet signs them,
and brings the answer back to the app. In 6529 Desktop 0.1.0-rc.4 and later,
the 6529 contract transactions listed under "Transactions sent from the
browser", including transfers of your 6529 NFTs, go the same way. No
transaction that approves tokens or makes a trade goes this way.

This works in 6529 Desktop builds that support it. In other builds the account
menu shows **Authorized only (wallet not connected)** and you connect a wallet
with **Scan with a phone wallet** instead.

## What is signed in the browser

- Decision votes and entries.
- Signed drops, accepting a wave's terms, quorum proposals and curation drops.
- Turning on signed messages for this computer.
- Letting this computer send and read [encrypted messages](../encrypted-messages.md).
- Submitting to The Memes and publishing a profile site.

## 6529 Network changes signed in the browser

In 6529 Desktop builds that support it, these 6529 Network signatures go to
your browser wallet too:

- Creating your identity, claiming or changing its handle, and saving your
  identity details.
- REP and NIC ratings of identities, and REP on waves.
- Giving this computer a session key (it then signs changes to your identity
  details, ratings, votes and poll answers without asking your wallet each
  time), and turning it off. The page shows the key; approve it only right after
  you chose **Give this browser a key** (or **Add votes to this browser**) in
  6529 Desktop.
- Votes, poll answers, and submitting or withdrawing entries on waves that
  moved to the 6529 Network.
- Editing an entry in its first 15 minutes on such a wave, from the 6529
  Desktop release whose host forwards entry edits. The ship order is below.
- Settling a decision's result once it is due (counting its votes), in 6529
  Desktop 0.1.0-rc.6 and later, whenever the website asks your wallet to sign
  one. Your wallet sends the settle on its own behalf, not for your identity,
  and pays the fee from its own $fake6529.
- Moving $fake6529 from your wallet to your identity, in 6529 Desktop
  0.1.0-rc.6 and later (up to 10,000 $fake6529 at a time).
- Taking the signed-in wallet out of its identity (**Leave this identity**), in
  6529 Desktop 0.1.0-rc.6 and later. Only the wallet that leaves signs this; the
  page refuses a request that names any other wallet.
- Adding a wallet to your identity, in 6529 Desktop 0.1.0-rc.6 and later. This
  is the first of two signatures, and your identity's signed-in wallet makes it.
  The page shows the wallet you add in full, in groups of four characters. It
  says that once the wallet joins, it can sign for your identity as your other
  wallets can: change the identity, spend its $fake6529, and add or remove
  wallets, yours included, as the 6529 Network's rules allow. The page offers
  Sign only after you tick **I control this wallet, and I want it to sign for my
  identity.** The wallet you add then makes the second signature on 6529.io with
  its own browser wallet, as before. That second signature is not sent through
  6529 Desktop.
- Delegations on the 6529 Network (**Delegations on the 6529 Network** in the
  Delegation Center), in 6529 Desktop 0.1.0-rc.6 and later: registering one for
  your identity or for this wallet only, and revoking one. The page shows the
  delegate in full, the collection, the use case, every token or the token ID,
  and when the delegation ends. It adds a warning for a high-impact use case:
  all, minting, airdrops, voting and governance, manage access, mint to address,
  primary address, and delegation management. The page signs a new delegation
  only when all of these hold:
  - the collection is one of the Delegation Center's: any collection, The
    Memes, Meme Lab or 6529 Gradient;
  - the use case is one of the Delegation Center's;
  - the delegate is not this wallet;
  - the delegation never expires, or ends at a time that has not passed.

  A revoke can name any record your identity or this wallet holds, including
  imported ones. A delegation to this wallet itself, such as a primary address
  naming this wallet, shows **Continue in your browser**.

- A moved wave's settings that live in its document (its name, chat links, slow
  mode, replies and **Admins can delete posts**), in 6529 Desktop 0.1.0-rc.6 and
  later, by the wave's controller or a member of its admin group on the 6529
  Network (the people 6529.io opens these settings for). See below.
- Cancelling one of your identity's waiting changes (**Cancel** under
  **Waiting changes** on your identity page), in 6529 Desktop 0.1.0-rc.6 and
  later. See below.
- Pausing a decision's results, resuming them (which also cancels a pause that
  hasn't started) and archiving a decision, by a manager of the decision's
  wave on the 6529 Network, in 6529 Desktop 0.1.0-rc.7 and later. See below.
- Making a group, changing a group in place, and disqualifying an entry, on
  waves that moved to the 6529 Network, from the 6529 Desktop release whose
  host forwards them. See below.
- Making a wave or a subwave on the 6529 Network, from the 6529 Desktop release
  whose host forwards it. See below.
- With a compatible Desktop release, granting proxy TDH, ending grants,
  changing the end date and rating with a grant. See below.
- The request for $fake6529 to pay network fees (the fee drip).

For a 6529 Network change, the browser page shows:

- what the change does;
- the identity it is for, or that it creates a new one; for a settle, that this
  wallet pays for it;
- the most network fee it allows, in $fake6529, the token that pays 6529
  Network fees and that 6529 hands out for free; you pay only what the change
  uses, with no tip;
- until when the signature can be used;
- every signed field.

Where 6529 Network data has them, the page also shows names for the IDs in the
request: your identity, the identity you rate, the wave, the decision (its
title on 6529.io, or its 6529 Network number), and the entry's 6529 Network
number and its author. It marks these names as not part of what you sign. For
votes, ratings, poll answers and handle changes, it says whether you can change
them later. You can change votes, ratings and poll answers again.
After a handle change, your old handle is held for 30 days, and then anyone can
claim it.

A settle names the decision, which of its results it counts and the most
entries this one request counts; a large result takes more than one request.
Settling only counts the votes the 6529 Network already holds: you choose no
score, winner or position. Under the network fee the page says that signing
costs nothing by itself: the fee is charged when the 6529 Network includes the
request, and still charged if someone settled the same result first and the
network refuses it. The page signs a settle only on the nonce lane that its
decision id picks: nonce lane 1, 4, 5, 6 or 7. It refuses a settle on another
nonce lane, and one signed for an identity, for no decision, counting no entries
or above the fee cap. Then nothing is signed, and the page says to start the
settle again in 6529 Desktop. A settle signed by a session key, or any key
other than the wallet's, is refused too.

When you give this computer a session key, the page also shows which actions
the key can sign, until when, the fee budget it can spend, and the whole key
with **Copy key**. It says where to turn the key off sooner: your 6529 Network
identity in 6529 Desktop, **Turn off** under **Sign on this browser**. A session
key's fee budget must be in $fake6529.

After you sign, the page says what you signed and that 6529 Desktop now sends it
to the 6529 Network. When the page refuses a request, it says that nothing was
signed. When the refusal says to continue on the website, the page offers
**Continue on 6529.io**, which also tells 6529 Desktop the request is over.

Before it offers a 6529 Network change for signing, the page checks that the
network still charges fees in $fake6529. While it checks, Sign is not offered.
If the network charges another token or the check fails, the page says so and
offers nothing to sign. It then offers **Continue on 6529.io**, and after a failed
check also **Check again**. For a settle it offers no **Continue on 6529.io**, and
says to start the settle again in 6529 Desktop.

A move of $fake6529 to your identity shows the exact amount and that it comes
from this wallet's own $fake6529. It shows the identity it goes to in full, with
its handle where 6529 Network data has one, and says a transfer can't be taken
back. Before it offers to sign, the page checks in 6529 Network data that this
wallet belongs to that identity. While it checks, Sign is not offered. If the
wallet belongs to another identity or to none, or the check fails, the page says
so and offers nothing to sign. It then offers **Continue on 6529.io**, and after
a failed check also **Check again**. The page signs only a move of $fake6529 from the
wallet's own account to an identity, on nonce lane 0, with no memo. It refuses a
transfer of another token, to an address, from your identity's account, above
10,000 $fake6529, or on another nonce lane.

A moved wave's settings change names the wave (with its name where 6529 Network
data has one). Before it offers to sign, the page reads the wave on the 6529
Network: it must be open, with the version and the three groups (view, chat,
admin) the change signs; and it reads the wave's current document and the new
one, each checked against its content id. The new document must be in the
form 6529.io writes (canonical JSON), with each setting of the type 6529.io
writes: the name 1 to 250 characters, the switches true or false, slow mode a
whole number of milliseconds from one second (1,000 ms). It then lists what
changes, each from its old value to its new one: the name (in full, emoji
included), links in chat, slow mode, who can reply, where replies show, and
**Admins can delete posts**. A reply setting the current document doesn't hold
shows as not set (6529.io then keeps its own).
While it checks, Sign is not offered. If the change doesn't match the wave (it
isn't open, or its version or groups differ), if the new document changes
anything else, holds a setting of another type, or changes something that
would look the same before and after (such as a hidden character in the name),
or if the check fails, the page says so and offers nothing to sign (with
**Check again** after a failed check, and **Continue on 6529.io**). The page
signs only a change at the wave's own scope: no decision, no new controller,
and a new document under a raw content id, on nonce lane 0.

Ship order: this part goes out with or after the website change that writes
these settings for moved waves (the Configuration panel and the wave header)
and the 6529.io mirror change that copies a change to a wave's document back
to 6529.io. Without the first, the site sends no such request; without the
second, 6529.io doesn't show the change.

A cancel names the waiting change by its id. Before it offers to sign, the
page reads your identity's waiting changes on the 6529 Network and says what
that change does (a wallet joining your identity or being removed from it,
with the wallet in full, or your identity's first signing rules) and the day
it applies, after 00:00 UTC. It offers Sign only while the change still waits
and the cancel ends at least one minute before the change applies, the limit
the identity page drafts a cancel with. A block from 00:00 UTC that day
applies the change before its transactions; if it includes a cancel that is
still valid, the network refuses the cancel and charges its fee. If your
identity has no such change waiting any more (it applied, didn't apply or was
cancelled), if the cancel stays valid too close to when the change applies, or
if the read fails, the page says so and offers nothing to sign (with **Check
again** after a failed read, and **Continue on 6529.io**). The page says that
a cancelled change doesn't apply and can't be brought back. It signs only the
cancel of a waiting change of your identity's wallets, with a change id,
signed by this wallet's own key, in the same nonce sequence as your identity's
other changes. It refuses a cancel of anything else (signing-rule changes,
recoveries and shared-account proposals), one for no identity or in another
nonce sequence, and one signed by a session key or any key other than the
wallet's.

Ship order for the cancel: each 6529 Desktop release bundles a pinned copy of
this website, and its release check refuses a bundle whose table of 6529
Network signatures differs from the app's own. Released 6529 Desktop builds
keep their own table whatever 6529.io serves, so 6529.io can ship this table
before 6529 Desktop 0.1.0-rc.6. The order: this change merges; then the 6529
Desktop change that forwards the cancel and a moved wave's settings change;
then 0.1.0-rc.6 is built with the website pinned at a commit that has both;
then 6529.io deploys at any time. If 0.1.0-rc.6 ships without the cancel, the
lines here and in the help that say the cancel goes to the browser page from
0.1.0-rc.6 come out.

Ship order for the entry edit (`SubmissionEdit`):

1. This change merges.
2. The 6529 Desktop change adds `SubmissionEdit` to its host's table, with the
   same body check and this website's fixtures.
3. The next 6529 Desktop release is built with the website pinned at a commit
   that has both.

Released 6529 Desktop builds keep their own table, so 6529.io can deploy this
change first. The release check refuses a website copy that has this table
without the host change, so the next 6529 Desktop release bundles this change
only together with it. Until that release, 6529 Desktop shows **Continue in
your browser** for an entry edit.

A decision's pause, resume or archive names the decision, with its wave's name
where 6529 Network data has one. The decision is named by its title on 6529.io,
or else by its 6529 Network number, so two decisions of one wave read apart. A
pause says when it starts, and a resume names the pause it removes. Before it
offers to sign, the page reads the decision, its wave, your identity's rights
in the wave and, for a pause or a resume, the decision's pauses on the 6529
Network. It makes the checks the decision page makes before it signs, since
the network still charges the fee of a change it refuses. It offers Sign only
when your identity manages the wave and:

- for a pause: it starts no later than the decision page starts one (two
  minutes after it's prepared), allowing ten minutes for this computer's
  clock. The decision is published, counts results, isn't counting one now
  and is at the settings version signed. It has no pause that lasts until
  it's resumed and fewer than 16 pauses that haven't ended. Its next result
  comes at least one minute after the pause starts;
- for a resume: the decision isn't counting a result now. The pause signed is
  the one the decision page's Resume removes now, at the version signed. That
  is the pause holding results (the latest to start, when several do), or
  else the next to start. For a published decision, the resume also stops
  being valid at least one minute before the next result time, and at least
  one minute remains until then;
- for an archive: the decision isn't archived, is at the settings version
  signed and isn't the wave's designated decision. Past a draft, only the
  wave's controller archives it.

It then says what it read. For a resume, that's whether it ends the pause
holding results (and since when) or cancels one that hasn't started. For an
archive, it's whether the decision is a draft, published or ended. Otherwise,
or if the read fails, it says why and offers nothing to sign (with **Check
again** after a failed read, and **Continue on 6529.io**). The page says that
entries and voting continue while results are paused, and that an archive
can't be undone.
It signs only what the decision page writes, on nonce lane 0, for an identity,
signed by this wallet's own key. A pause is a new one with no end and reason
OTHER. It starts exactly when its signature stops being valid, so no block can
include it after it starts. A resume removes one pause by its id and version.
An archive has disposition ARCHIVE.

The decision page sends these three in 6529 Desktop as it does on the web. If
6529 Desktop doesn't sign this website's table of 6529 Network signatures (an
older or a different 6529 Desktop), the request isn't sent and nothing is
signed. 6529 Desktop says the browser page would not sign it, and the decision
page says this version of 6529 Desktop can't sign the request: update 6529
Desktop, or open the decision on 6529.io in a web browser.

Ship order for these three:

1. This website change merges. It removes the decision page's refusal in 6529
   Desktop in its own commit.
2. The 6529 Desktop change that forwards them merges. It builds on the 6529
   Desktop entry edit change, since this table also holds `SubmissionEdit`.
3. After both merge, 0.1.0-rc.7 is built with the website pinned at a 6529.io
   production commit that has both.

Released 6529 Desktop builds keep their own website copy and table, so they
don't send these: use 6529.io in a web browser. 6529.io can deploy at any
time. If 0.1.0-rc.7 ships without them, the lines here and in the help that
say they go to the browser page from 0.1.0-rc.7 come out.

A new group (`GroupCreate`) names no ID: the page says that it makes a new
group on the 6529 Network that your identity controls, that the 6529 Network
shows everyone its limits and the wallets it lists or leaves out, and that
only your identity can change it later. A change to a group in place
(`GroupReplace`) names the group and says that waves that follow it,
including waves other people run, use the new definition from then on, and
that the group keeps its controller. Either one's definition is in the
signed fields. The page signs a group only as the group editor writes it:

- public, with a description (its name and form) that the signature commits
  to;
- either the wallets listed alone, at least one, or one to three limits (TDH,
  REP received and NIC, at most one of each, each from a minimum to a maximum
  that the form can write), so the group never lets everyone in;
- at most 16 wallets listed and 16 left out, each a wallet address, in order,
  with none in both lists;
- for a change, a named group at its current version, with no new
  controller.

A disqualification (`ModerationDecide`) names the entry and its wave, with the
entry's 6529 Network number, its author and the wave's name where 6529 Network
data has them. The page says that a disqualified entry can't win, that this
can't be undone, that its voters get those votes back the next time they vote
in its decision, and that the signature holds only a fingerprint of the
reason, not the reason itself. It signs only the disqualification of one
entry, with a reason, that doesn't end.

A new wave (`WaveCreate`) names no ID: the page says that it makes a new wave
on the 6529 Network that your identity controls and manages, that the wave's
name, description and settings are in its document, which the signature names
by its content ID, and that 6529.io shows the wave once it has copied it from
the 6529 Network. The page signs a new wave only as **Create Wave** and **New
subwave** write it: a chat wave with no other controller named, each of its
three groups (view, chat, admin) a group that follows its latest version, or
none, and a document under a raw content ID. A subwave's parent is named in
its document.

All four are signed for your identity, by this wallet's own key, on nonce
lane 0. The 6529 Network checks that your identity controls the group, or
manages or moderates the wave, when it includes the change.

Ship order for groups, disqualifying and new waves (`GroupCreate`,
`GroupReplace`, `ModerationDecide`, `WaveCreate`):

1. This change merges, and for `WaveCreate` the website change that makes new
   waves on the 6529 Network too.
2. The 6529 Desktop change adds the four operations to its host's table, with
   the same body checks and this website's fixtures.
3. The next 6529 Desktop release is built with the website pinned at a commit
   that has both.

Released 6529 Desktop builds keep their own table, so 6529.io can deploy this
change first. In a 6529 Desktop build whose table lists them, changing a group
in place and disqualifying an entry go to the browser page. A 6529 Desktop that
doesn't report this website's table refuses them before anything is signed,
and the dialog says to continue on 6529.io in your browser.

A new group in a moved wave's group editor is set on the wave next, which
changes the wave's groups, and 6529 Desktop doesn't send that. So the editor
still makes no group in 6529 Desktop: before anything is read or signed, it
says that 6529 Desktop can't change a wave's groups yet and to use 6529.io in
a web browser. Making a wave stops in 6529 Desktop until the website change
that makes new waves on the 6529 Network drops its own stop. Whichever of this
change and the decision change above lands second regenerates the fixtures and
the table hash.

For a proxy TDH grant, check each holder's full identity ID or wallet
address, the amount, the scope and the end date in UTC. Your identity keeps
its TDH. Holders can use it only within the scope of the grant. Voting
rights start after the next daily TDH update.

The browser page checks these limits before asking your wallet to sign.

- Choose at least one use. A grant can cover votes, REP, NIC and wave REP.
  You can limit it to specific waves, decisions or categories.
- List up to eight IDs across those limits. Each list must be in order,
  without duplicates. Leave a list empty if the grant covers every item
  of that kind.
- Name 1 to 20 holders, or at most 18 if any holder is a wallet.
  Your identity and its wallets cannot hold your own grants.
- Grant at least 1 TDH to each holder. You can use one amount for all
  holders or set each amount separately.
- The page accepts end dates from tomorrow through 366 days ahead in UTC.
  The network requires a new grant to end 2 to 366 days after the current
  TDH day.

To end grants, check each grant ID in the list. You can end up to 16
grants at once. Your identity can end grants it made or holds. A wallet
holding a grant directly pays its own fee in $fake6529. When a voting
grant ends, the grantor's votes count again after the next daily TDH update.

When you change an end date, check the full grant ID and the new date in
UTC. Both parties can shorten a grant. Only the identity that made it can
extend it.

A proxy rating uses the rating budget of the identity that made the grant.
The page shows the grant ID, the identity or wave you are rating, the value
and the category if one applies. A rating of zero removes the rating you
made through that grant. The network checks that the grant covers the rating.

Other transfers, the added wallet's own signature, a wave's groups or
controller, and decision settings are not sent this way: they show
**Continue in your browser**. A 6529 Desktop build that does not support 6529
Network signatures, or supports an older list of them, shows **Continue in your
browser** for all of them.

## Transactions sent from the browser

In 6529 Desktop builds that send transactions, these are sent to your browser
wallet:

- Delegations: register, update and revoke (also as a delegation manager),
  batches of up to five, and collection or use-case locks.
- Minting The Memes (also for another wallet) and NextGen.
- Topping up your Memes subscription balance (up to 10 ETH).
- Transferring your 6529 NFTs (The Memes, Meme Lab, 6529 Gradient, NextGen) from
  your collection: up to 50 different The Memes or Meme Lab tokens (and up to
  10,000 copies each) per collection at a time; 6529 Gradient and NextGen
  tokens go one transaction each. Plain ETH sends are not supported.
- 6529 Provenance publishing on the pinned Sepolia test registries: opening a
  release, publishing records into it (up to 20 records per transaction; 15 of
  any size always fit) and sealing it.

Market trades and validator sessions are not sent to the browser: those pages
show **Continue in your browser** and open the same page on the website, where
your browser wallet signs directly. NextGen burn-to-mint, a transfer of more than 50
different The Memes or Meme Lab tokens of one collection, and a transfer to your
own signed-in address, show **Continue in your browser**
in place of their send button. In a 6529 Desktop build that does not send these
transactions, the mint, top-up, delegation, consolidation and transfer buttons
show "Update 6529 Desktop, or continue in your browser" instead. Any other
action that would send a transaction opens a **Transaction** dialog with the
same choice.

For a transaction, the browser page shows:

- What it does, the contract name with its full address (linked to
  Etherscan), the network (the Sepolia test network is highlighted), the number
  of cards or tokens, and the amount in ETH plus the network fee your wallet
  sets.
- Everything the transaction sends: every decoded value and the call data.
- A check that the transaction would go through now. If it would fail, Send is
  not offered. Use **Check again**, for example once a mint window opens. If the
  check cannot run, you can **Check again** or **Send anyway**.
- For a mint, whether the amount matches the current price; if it does not,
  Send is not offered.
- For a high-impact transaction (a delegation that lets another wallet act for
  you, acting as a delegation manager, minting for another wallet, a top-up
  over 1 ETH), what it changes and an **I understand** box you tick before
  **Send in wallet**.
- For an NFT transfer, the recipient's full address in groups of four
  characters, the 6529 profile it belongs to (from 6529 profile data, not part
  of the transaction), a warning when the address is a contract, and a box
  ("I checked that this is the right recipient. Transfers cannot be undone.")
  you tick before **Send in wallet**.
- For provenance publishing, the release and every record (subject, record
  type, schema, content hash, CID, the version it follows, with 0 marked as a
  new subject, and the effective time the publisher states), the release header
  when opening, or the expected record count when sealing; and a check that your
  wallet is a publisher or the owner of the registry. If it is neither, Send is
  not offered.

The request waits for five minutes. With less than 45 seconds left, Send is not
offered; start again from 6529 Desktop. After you send, the page shows the
transaction with a link to Etherscan and returns to 6529 Desktop, which checks
the transaction on chain before it reports success.

## Safe transactions for 6529 Provenance

A signer of the 6529 Provenance test Safe (Sepolia) can approve governance
actions on the two registries that Safe owns: registering canonicalizations,
record types and schemas (by hash and CID), granting or revoking publisher
keys, deleting record versions or subjects, freezing a registry, declaring a
successor, and transferring or accepting ownership. Several registrations can
go in one batch of 2 to 16 actions; deleting, freezing, declaring a successor
and ownership changes are only signed on their own.

The browser page shows the Safe with its threshold, the network, the Safe
transaction number (nonce, marked as queued when later than the Safe's next
one), and every action in order with its registry and decoded values. It checks
on chain that the Safe owns each registry (for accepting ownership: that the
Safe is the pending owner), that your wallet is one of the Safe's signers and
that the transaction number is not used; if any check fails or cannot run,
nothing is offered to sign (use **Check again**). High-impact actions show a
warning and an **I checked this action and want to approve it** box. Signing
costs no gas: the action happens when enough signers approve and someone
executes it. A 6529 Desktop build that does not sign Safe transactions shows
"Update 6529 Desktop, or continue in your browser".

## User Journey

1. In 6529 Desktop, start an action that needs a signature (for example, vote
   in a decision). A **Signature request** dialog opens with a request code such
   as `A1B-2C3`, and your browser opens a **Sign for 6529 Desktop** page.
2. In the browser, check that the page shows the same request code. The page
   shows what you are about to sign in plain words, and **Everything you sign**
   lists every signed field. For a drop or a decision the dialog and the page
   also show a **Content fingerprint** such as `2c26b46b…6266e7ae`; check that
   they match. When 6529 Desktop sends the content, the page shows it (the
   wave, the text, media, quoted drops, metadata and any wave terms; or your
   vote or entry) only after recomputing the fingerprint from it, with
   **Everything this signature commits to** and the message itself. When it
   does not, the page says the content is identified only by its fingerprint.
3. Connect the wallet of the account you are signed in with, and switch to the
   requested network if asked. Select **Sign in wallet** and approve in your
   wallet, or select **Decline**. If you close or refuse the prompt in your
   wallet, the page says nothing was signed or sent, and you can select **Sign
   in wallet** again or **Decline**. If your wallet reports an error, a red
   alert says it did not sign and nothing was sent.
4. The browser opens 6529 Desktop again with the answer, and the action
   continues in the app. You can close the browser tab.

A signature request and a transaction each wait for five minutes. Use
**Open the page again** in the dialog if
you closed the browser tab (up to three times), or **Cancel** to stop.

## Checks and costs

- The browser page shows only requests that this run of 6529 Desktop signed. It
  checks each request's signature against the key that this run of 6529 Desktop
  reports from its own local server. A link from anywhere else shows "did not get
  a valid request" and offers nothing to sign. The check does not tell a request
  you started from one that script in the app asked for, because 6529 Desktop
  signs every request it accepts: read what the page shows before you sign.
- The page refuses to ask your wallet to sign anything it cannot show in plain
  words, including any sign-in message. Sign in from 6529 Desktop instead.
- Content that does not match the fingerprint in the message is never shown:
  the page refuses the request.
- The **Signature request** dialog stays on top of any other window in the app
  (such as the Terms of Service), so you can always compare the code or cancel.
- 6529 never asks for your recovery phrase or password. Signing a message
  costs nothing; a transaction costs a network fee (gas), which your wallet
  shows before you confirm. A 6529 Network change can cost at most the network
  fee the page shows. Giving this computer a session key also lets the session
  key spend up to its fee budget (at most 100 $fake6529) until it ends or you
  turn it off.
- Switching to another profile or signing out cancels an open request.
  Signing out also stops offering browser signing to that profile until it
  signs in with a browser wallet again.

## Troubleshooting

- **The browser page says the request expired:** start the action again in
  6529 Desktop.
- **"This browser wallet is connected as …":** the page shows the connected
  account and the one 6529 Desktop asked to sign. Select that account in your
  wallet extension, or select **Disconnect wallet** and connect it.
- **"The browser page would not sign this request":** use **Continue in your
  browser**.
- **"6529 Desktop does not send this transaction to your browser wallet":** use
  **Continue in your browser** and finish on the website.
- **"Update 6529 Desktop, or continue in your browser":** this 6529 Desktop
  build does not send transactions. Update it, or finish on the website.
- **"Your wallet reports it sent the transaction … could not confirm it yet":**
  do not send it again. Open it with **View on Etherscan** and wait for it.
- **"The transaction … on chain is not the one 6529 Desktop asked for":** check
  the transaction on Etherscan and in your wallet.
- **"A transaction you approved after its request ended was sent":** it was
  sent even though the request had ended. Check it on Etherscan before you try
  again.
- **"The signature could not be checked against your account":** smart-contract
  wallets such as Safe cannot sign here. Use **Continue in your browser**.
- **"Another signature request is still open":** finish or cancel the open one
  first.

## Localization fallback debt

| Field                     | Current exception                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route or component        | `/browser-connector` wallet requests (`BrowserWalletRequestPanel`), the in-app `DesktopWalletRequestDialog`, `ContinueInBrowserNotice` and `DesktopWalletTransactionGate` |
| Untranslated surface      | All `browserConnector.wallet.*` (including `.schema.*`, `.format.*`, `.refusal.*`), `browserConnector.network.*` and `desktopWalletRequest.*` copy                        |
| Current fallback behavior | The copy exists only in the `en-US` source dictionary; other locales fall back to `en-US`                                                                                 |
| User impact               | 6529 Desktop users with another locale see this signing flow in English; the signed messages themselves are not translated by design (they are signed byte for byte)      |
| Owner or follow-up        | Frontend localization maintainers; add `en-GB`, `fr-FR`, `es-ES` and `de-DE` entries in the progressive i18n workstream when the new 6529 Desktop is released             |

## Related Areas

- [Get started](flow-getting-started.md)
- [Wallets, IPFS, updates, and logs](feature-wallets-ipfs-and-about.md)
- [Encrypted messages](../encrypted-messages.md)
