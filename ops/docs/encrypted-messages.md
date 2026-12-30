# Encrypted messages

## Overview

Encrypted messages are end-to-end encrypted direct messages and group chats.
Only the people in a chat can read it: messages are encrypted on the sender's
device and decrypted on each member's device. 6529.io delivers the encrypted
data and orders group changes, but it cannot read messages, group names or the
member list inside a chat. It does say which profile a device belongs to.
Members' devices therefore add a person's new device on their own only when a
wallet already trusted for that person signed it and the signature checks out
on their device (see [Device trust](#device-trust)). Once that person has turned
on chat protection, one of their devices has to approve it instead
(see [Post-quantum device approval](#post-quantum-device-approval)).

Chats use the MLS protocol (RFC 9420) through a WebAssembly build of OpenMLS
that runs in the browser or app. Keys are agreed with a hybrid post-quantum
method, X-Wing, which combines ML-KEM-768 with X25519. Recorded messages stay
confidential as long as either part holds, so a future quantum computer that
breaks X25519 alone cannot read them. Chats have used the MLS ciphersuite
0x004F, with AES-128-GCM messages and SHA-256 hashes. They are moving to
0x004E (AES-256-GCM, SHA-384). Once a device has confirmed the upgrade, the
chats it starts use 0x004E, and chats started before stay readable but
read-only; each can be continued (see
[Moving to stronger encryption](#moving-to-stronger-encryption)). Device
signatures use Ed25519, which is not post-quantum; they protect who sent a
message, not its secrecy. Both suites are draft code points; if the one in
use changes before it is final, each device sets up encrypted messages again
(one more wallet signature).

Existing direct messages are not end-to-end encrypted, and 6529 deletes
them from its servers, backups included, on **1 December 2026**, except
anything 6529 is legally required to keep (see
[Unencrypted direct messages](#unencrypted-direct-messages)). Until then you
can export them or move them into an encrypted chat.

## Names that temporarily show as Unknown member

"Unknown member" means this device cannot currently resolve the person's name;
it does not by itself mean they left. Known names and device owners are retained
when a lookup fails. Temporary lookup failures are retried a limited number of
times, with increasing delays and the server's rate-limit cooldown. Reopening a
chat or returning online can resume eligible lookups. Older messages with a
recoverable missing author are corrected as their history is opened, without
resetting encryption or deleting messages. A person who cannot be resolved can
continue to appear as Unknown member.

## Availability

- On in production and staging, behind the `NEXT_PUBLIC_E2EE_DM_ENABLED`
  build flag. A build with the flag off returns 404 on the encrypted routes
  and shows none of the controls below.
- A signed-in own profile is required. Setup may connect a wallet for approval, or use a source-browser-approved connection-sharing link in the apps. Once enrolled, a live wallet connection is not needed.
- Not available while acting as a proxy. Encrypted chats belong to your own
  profile; the pages explain this and show nothing else.
- The browser needs WebAssembly, IndexedDB and Web Crypto. Browsers without
  them see "This browser can’t use encrypted messages".
- 6529 Mobile and 6529 Desktop: see
  [In 6529 Mobile and 6529 Desktop](#in-6529-mobile-and-6529-desktop).
- Encrypted messages run in one tab at a time per profile. Other tabs show
  "Encrypted messages are open in another tab." with **Use here**, which moves
  them to that tab and pauses the first one. Closing the tab that has them
  lets a waiting tab take over.

## Writing messages

Encrypted and ordinary messages use the same rich-text editor. Custom emoji
shortcodes render as inline images while composing and editing; encrypted drafts
keep their shortcode representation for encryption and sending. GIFs can be
sent as encrypted attachments. Their search and previews connect publicly to GIPHY.

### Polls

In supported builds, select **Create poll** on desktop, or open **+** and select
**Poll** on mobile, in an encrypted DM or group chat.
Enter a question and two to ten choices in the inline composer. Choose
**Single** or **Multiple**, then select **Post poll**.

Select your choices and choose **Vote**. Use **View results** to see the tally,
then select a result row to see who chose it. Use **Change vote** to update or
clear your vote. The creator can select **End poll** to stop voting.
People who join a group after the poll was posted need a new poll to participate.

Messages support the same Markdown formatting as ordinary chats: headings,
**bold** and italic text, strikethrough, lists and task lists, quotes,
inline and fenced code, tables, separators and links. Encrypted messages also
support footnotes. Code blocks use
syntax highlighting, and member mentions and custom emoji stay literal inside
code. Extra blank lines keep their spacing when you send or edit a message.

Encrypted notification previews use the same local Markdown renderer in the
notification overview and on the notifications page. Previews stay compact;
message links and images appear as labels, and selecting the notification opens
the encrypted chat.

Links to 6529 pages open in the current tab on the web or stay inside the app
when you select them. External links open separately. Links stay as text in
the chat, with preview cards and embeds disabled. A Markdown image is
shown as a link using its alternative text (or a label identifying the image host); select the link to
open it. To show an image privately inside the chat, attach or paste the image
so it is encrypted on your device.

The encrypted chat list and sidebar show a one-line preview of the latest
message. Bold, italics and strikethrough keep their formatting; inline and fenced
code use compact monospace text. Paragraphs, headings, quotes, lists and tables
collapse into one line. Links show their labels and Markdown images show their
alternative text or **Image link**. Selecting the row opens the chat; preview
links and images do not open or load separately. Long previews end with an
ellipsis. Custom emojis render inline at a compact size, while code keeps emoji
shortcodes literal.

Below your pins, chats with the most recent activity come first. Messages,
reactions, edits, deletions, poll votes and changes people make to the group
can move a chat up. Safety code changes and device updates stay in the
timeline and leave the chat's date and position alone. The preview keeps
showing the latest message. Chats with no known activity date appear last.
Older chats and backups can lack a reliable date for an edit or reaction.
In that case, the inbox uses the most recent activity it can date.

Open **Messages** to see all your chats. On desktop, select a chat to move
the list to the left and open the chat beside it. Choose another chat to switch.
To expand the list again, select the open chat, use the back arrow or select
**Messages** in the navigation bar. You can also press **Escape** when focus
is outside the editor and no menu or dialog is open.

On a phone, the chat fills the screen. You can tap the back arrow to return
to your place in the list even while the chat loads. Tap the name or avatar
to open **Chat info**, or use the search button to search that chat on your
device.

Use the pin icon on a chat row in the encrypted inbox or sidebar to keep the
chat above unpinned chats. When a row shows a timestamp, the pin sits just to
its left. On desktop, hover the row or tab to the icon. On a touchscreen,
tap the icon. Select the filled pin to unpin the chat. **Chat info**
also has **Pin to top** and **Unpin chat**. Your pin follows the direct
conversation when it continues in a new encryption session. Pins sync privately
to your other trusted devices after they connect. If encrypted sync is off, the
pin is saved on this device until sync is available.

Drag a pinned chat row to move it among your pins. On a touchscreen, hold until
the row lifts, then drag vertically. On supported iPhones, you feel a light tap
when it lifts. Release a lifted row in place to leave the order as it was. With
a keyboard, focus the chat, press Space, move it with the arrow keys, then
press Space again to save. Press Escape to cancel. New pins and re-pins go to
the bottom. Your order syncs privately to your trusted devices and is included
in encrypted backup when enabled.

On mobile web and in the app, open **+** beside the message input for **Attach**,
**Poll** when available, and **GIF**. The tray opens below the input and closes
when you pick an action, start typing, or tap outside it. On desktop, these
actions sit to the left of the input. The emoji button sits inside the right
edge of the input and Send sits beside it. The emoji button uses the regular
composer’s desktop popover and mobile slide panel. Encrypted emoji choices remain private and do not
update ordinary reaction history. Selecting an emoji preserves the draft and
inserts it at the caret. On desktop, the Send tooltip explains Enter to send and
Shift+Enter for a new line. Mobile web and the app use the Send button; Return
does not submit. With an empty input and no reply, edit or attachment in progress,
Arrow Up edits your latest eligible message. On mobile web and in the app,
an accepted send removes input focus and dismisses the keyboard. A failed send
restores the draft without deliberately dismissing the keyboard. A delayed send
does not remove focus from a new draft you have already started. Closing the
native keyboard removes focus and restores the normal bottom safe-area clearance.

## Signing out

When this browser holds encrypted messages, **Sign out** and **Sign Out All
Profiles** ask first whether to **Remove encrypted messages from this
browser**. If you keep them, the chats and this browser's encryption keys
stay saved here, ready for the next sign-in. Removing deletes the chats,
attachment keys, unsent messages and encryption keys saved here: for the
profile you sign out of, or for every profile with Sign Out All Profiles.

- You stay a member of your chats: this browser's earlier registration stays
  listed under your devices until its permission expires.
- This browser must then be set up again for encrypted messages and counts
  as a new device, towards the device limit.
- Without [encrypted backup](#encrypted-backup) the deleted history cannot be
  recovered; with it, restore the history with your recovery code after you
  set this browser up again.
- Sign out has removal off by default. Sign Out All Profiles has it on by
  default.
- When backup is on, removing first uploads the latest changes. If that
  upload fails, nothing is removed, the option turns off and the dialog
  explains why; select it again to remove the messages anyway.
- Signing out because a session expired or became invalid never removes
  anything and shows no prompt.

## Location in the site

- `/messages` lists your chats on this device. Old `/messages/encrypted`
  links open the same inbox.
- On desktop, `/messages?create=wave` opens **Create Wave** over the inbox.
  A `/messages?drop={id}` link opens the drop if you have access. Close the
  dialog or drop to return to the inbox.
- Select the gear for message settings or **Devices & security** to manage
  devices and encrypted backup in Preferences (`/preferences?tab=security`).
- Select **+** to start a direct message or group at `/messages/new`.
- `/messages/encrypted/{chat}` opens one chat. Its address uses a random
  chat handle.

- A plaintext direct message shows **Not end-to-end encrypted** in its header
  with **Start encrypted chat**. In the app, tap the open-lock button next to
  the chat name.

## Turning it on

Open the setup action in the account menu, Preferences → **Devices & security**,
or the composer notice. Each opens the same permission dialog. You can also
open **Messages** to set up encryption. On a phone, the signature button
sits below the scrollable explanation. Setup does not open automatically
after sign-in. Once you sign for setup, the
app shows **Finishing encrypted message setup…** while it turns encryption on.

The explanation and signature button name the permissions this device needs:

- Neither permission is on: **Turn on signed posts and encrypted DMs**, with
  separate **Signed Posts** and **Encrypted DMs** sections and **Sign to enable
  both**. The composer's first-time notice uses the same title, so it and the
  dialog it opens name the same permissions. Once signed posts have expired,
  the notice is titled **Signed posts have ended in this browser**; when
  encrypted DMs can be turned on too, its text says the same signature also
  turns them on, and **Renew** opens **Turn on signed posts and encrypted
  DMs**.
- Only signing is missing: **Turn on signed posts** and **Sign to enable Signed Posts**.
- Only encryption is missing: **Turn on encrypted DMs** and **Sign to enable Encrypted DMs**.
  This requests encryption alone and keeps the existing signing permission.

A device that used the earlier encryption sees **Upgrade encrypted messages**
instead of the first-time wording; see
[Moving to stronger encryption](#moving-to-stronger-encryption).

When encryption is included, the card explains all of the following:

- One wallet signature authorizes this device for 180 days, without a prompt
  per message.
- The signature cannot move funds, change your profile or act as an admin.
  It creates no transaction and costs no gas.
- Only chat members can read the messages; 6529 cannot read them.
- History lives on your devices. Losing every copy, or clearing the last
  device's data, loses that history unless you have an
  [encrypted backup](#encrypted-backup) and its recovery code.
- Permissions can be revoked in Preferences → **Devices & security**.

Selecting a setup entry does not immediately open the wallet. Review the card,
then select its **Sign** button. A disconnected wallet is connected first and
signing resumes when the matching wallet connects. Canceling setup leaves you
signed in. The dialog keeps its heading and actions visible while the explanation
scrolls; on a phone it leaves space around the dialog and respects the safe area.

Ordinary web sign-in can itself include a combined grant. When that happens,
the encryption engine adopts it without another signature, including if the
setup page was already open. Signing and encryption still use separate keys.
If this browser already saved an encryption device, **Sign to enable both**
signs for posts and resumes that device using its existing approval. Its key
and chat history are kept. If that encryption approval needs renewal, signing
stays on and encryption requests its own approval separately.
If combined setup cannot finish, the page explains the result and offers explicit
next actions. It does not silently request a different permission. If signing
succeeds but encryption registration fails, signing stays on and encryption can
be retried separately. If encryption registration is still running after about
20 seconds, the card says signed posts are on and encrypted DMs are still
finishing setup; it closes once encryption is on and reports a failure only if
registration actually fails.

After a signing permission or an encryption device is stored, the site asks the
browser to keep its storage persistent. Some browsers decide this silently;
others ask. Browsers can otherwise remove site storage when space runs low,
which removes this browser's keys and its encrypted history.

On Safari, the site's data can be deleted if you do not open 6529 for 7 days;
the card says so on Safari.

### Renewal and revocation

A grant normally lasts 180 days. During its last 14 days, the avatar status shows
when the permission expires and a dismissible renewal reminder appears:

- Signing-only grants: in Waves.
- Encryption-only grants: in Messages, including the inbox and selected chats.
- A combined grant: in both Waves and Messages.

In a selected conversation, the reminder sits above the composer. Renewing an
existing encryption device keeps its keys and saved history. Expiry stops its
authorization; it does not erase saved history by itself. If local keys/data
were removed, renewal cannot recreate them: restore a backup where available.

Preferences → **Devices & security** identifies each grant's permissions and
explains what **Revoke** will disable. Revoking a combined grant disables both
Signed Posts and Encrypted DMs; a separate grant disables only its own permission.
These are not separate revoke switches within a combined grant. When
encrypted messages are on in this browser, revoking a combined grant also signs
its encrypted device's revocation, so your other devices and that device can
verify it. Revoking this browser's own grant clears its local encrypted history
and keys right away. Another device deletes its history once it confirms the
revocation came from a device of yours it trusts; otherwise (for example when
encrypted messages are off in the browser you revoke from) it stops and keeps
that history until it is removed there. The dialog says which applies. If this
browser cannot sign that revocation (for example the request fails), the grant
is still revoked and a notice says that device keeps its history until it is
removed there. Reauthorizing
later creates a new device; it does not bring that deleted local history back.
Earlier Signed Posts remain verifiable after revocation.

To preview renewal layout, add `?showRenewal=true` to a `/messages` or `/waves`
URL. It has no effect on the homepage or other areas. When no grant is actually
due, this displays preview wording with renewal actions disabled, rather than
claiming your permissions are expiring.

## Starting a chat

Select **Direct Message** on someone’s profile or profile card to open
**New message** with that person already selected. From there, use **Open
chat** for an existing encrypted conversation or **Start chat** for a new one.
Opening the composer creates no conversation.

When you open a chat from **Messages**, the newest message stays in view
as earlier messages load. Scroll up to read older messages.

In the 6529 app, tap the back arrow beside the chat avatar or swipe right
to return to **Messages**. This also works when you open a chat from a
profile or link. The arrow stays visible on iPad in portrait and landscape.

1. Select **+** beside **Messages** to open **New message** at `/messages/new`.
   On desktop, the chat list stays beside the form.
2. Search in **To** and select the people you want to chat with. Each person
   shows whether they can receive encrypted messages. You can retry a failed
   check or remove someone while keeping the rest of the selection.
3. Select **Start chat**. One recipient starts a direct message. With two or
   more, you can enter an optional group name that only members can see. To
   start a group with one other person and add people later, use **More options**.
4. If you already have a matching encrypted DM or group on this device, select
   **Open chat**. For several matching groups, choose one first. A group matches
   when it has the same current members. If your chosen group stops matching,
   choose again. **Start a new group** lets you create a separate chat with the
   same people.

If someone cannot receive encrypted messages, the composer shows why and keeps
the recipients and group name while you adjust the selection. Before the
unencrypted messaging cutoff, the composer can offer **Continue unencrypted**
after showing the retention warning. In a group, first choose **Use unencrypted
chat instead**. If you used **More options** to start a group with one other
person, **Use unencrypted DM instead** lets you continue as a direct message.

A direct message has exactly two people. A device joins one only when you are
one of the two people it names, the invitation comes from one of you, and
every device in it belongs to one of you; otherwise the invitation is not
joined. A chat marked as a direct message that holds anyone else is listed on
its own, titled by everyone in it rather than under one person, and you can’t
send in it.

**Chat history** above the timeline lets you open earlier chats with that
person, including imported messages kept in the earlier chat. Messages and
search stay within the selected history; histories are not copied together or
deleted. Old chat links still open their original history. **Open current chat**
returns to the active conversation. If no usable chat remains, **Continue
encrypted chat** starts a replacement with that person (subject to their current
message preferences and device availability).

Two participants or devices can still start chats at the same time. They share
one list entry once this device knows both chats, and both histories remain
selectable. This does not impose a global server-side limit on MLS groups.

From a plaintext direct message, **Start encrypted chat** opens the composer
with the same people already chosen. A new encrypted chat starts with an empty history.

## Moving to stronger encryption

Encrypted chats are moving from the MLS ciphersuite 0x004F (AES-128-GCM) to
0x004E (AES-256-GCM). When the move reaches 6529.io, each device confirms it
once; your decrypted history, attachments and chat threads stay on the
device. Until then, chats keep using 0x004F and none of the steps below
appear.

- **Confirming on a device.** A device that used the earlier encryption shows
  **Upgrade encrypted messages** in place of the first-time setup card:
  "Encrypted messages are moving to stronger encryption. Confirm once in your
  wallet to continue; your messages stay on this device." It also says how
  many existing conversations stay readable. **Sign to upgrade Encrypted DMs**
  asks for one wallet signature. If Signed Posts are also off, the card keeps
  **Sign to enable both**, and a combined sign-in can carry the upgrade
  without another prompt. The card shows "Couldn’t upgrade encrypted messages.
  Try again." if the upgrade fails. The setup dialog, the account-menu entry
  and the Preferences → **Devices & security** button also read **Upgrade
  encrypted messages** while the upgrade is pending.
- **Earlier conversations.** Chats started before the move are read-only:
  their messages stay readable and searchable, but you can’t send, edit, react,
  rename, change members or leave them. The list labels them **Read-only**,
  and the composer is replaced by "This conversation moved to stronger
  encryption. Its messages stay readable here, but you can’t send new ones."
  A keyboard **Skip to the end of this conversation** link jumps past the
  messages to the action. If a chat turns read-only while you are typing in
  it, focus moves to the action; otherwise screen readers hear the change once.
- **Continuing a direct message.** Select **Continue the conversation**. It
  opens the current session with that person, or starts one on the new
  encryption. Both sessions stay in one list entry, and **Chat history**
  switches between them. If the other person hasn’t confirmed the upgrade
  yet, the page says they will be reachable once they open 6529.io and
  confirm the upgrade. Their direct-message preferences and blocks apply as
  when starting a new chat.
- **Continuing a group.** Select **Start again with the same members**. It
  creates the new group once, with the same name and you as its admin, and
  opens it. Once this device has the new group, the action reads **Open the
  new conversation**. Members
  whose devices haven’t confirmed the upgrade are left out: the page names
  them and offers **Open the new conversation** instead of opening it
  directly. Add them later from **Chat info** once they open 6529.io and
  confirm the upgrade. If nobody else can be added yet, the page says the
  other members will be reachable once they do.
- **The new conversation.** Its timeline opens with "This conversation moved
  to stronger encryption. Earlier messages are kept in the previous
  conversation." and **View earlier messages**, which opens the read-only
  chat when this device has it.
- **Messages that had not gone out yet.** A message of yours that was still
  waiting to send when the chat moved stays in the read-only chat, marked "Not
  sent: this chat was upgraded". It is kept on this device only and is never
  sent by itself. **Resend in the upgraded chat** sends a copy (text, mentions
  and attachments; not the reply it answered) in the conversation that
  continues it, starting that conversation if needed. **Delete** removes it
  from this device after you confirm. Either way the page says what happened
  and moves focus to the continue action. If the other person hasn’t
  confirmed the upgrade yet, resending says so and keeps the message.

## In a chat

- In a direct chat, select the person's name or avatar in the header or chat
  introduction to open their profile. Group titles stay as group titles.
- Message authors have the same profile links, level, artist badges and
  profile-wave badge as ordinary messages, where those apply. Hover over a
  name or avatar on desktop for the profile card. Select a profile-wave badge
  for the usual wave navigation or mobile preview.
- Select a highlighted member mention to open that person's profile. If a
  profile cannot be resolved, its unavailable details are omitted; messages
  remain readable on this device.
- On desktop, Enter sends and Shift+Enter starts a new line. On mobile, Return
  starts a line and the Send button submits; see [Writing messages](#writing-messages).
- Type `@` to mention a member.
- Select **Add emoji** inside the message box to open the emoji board. Search
  or browse standard emojis, skin tones, and the **6529** custom collection.
  The selection replaces highlighted text or goes at the cursor. You can also
  use the board while editing. Custom emojis render as inline images while composing, editing and reading.
  Their `:name:` shortcodes are preserved in the encrypted message text.
- In a message's menu, choose a quick reaction or **More reactions** to open
  the full emoji board, including custom emojis. Select an existing reaction
  to add or remove yours. On desktop, hover over or focus a reaction to preview
  who reacted. Press Down Arrow on a focused reaction to open the full
  **Reactions** list. On a touch screen, press and hold a reaction to open the
  same list. Emoji choices in encrypted chats do not enter the ordinary chats'
  frequently-used emoji history.
- Custom emojis load together as one public collection, independently of the
  messages in a chat. If the collection cannot load, the board keeps standard
  emojis available and offers **Try again**. Custom emojis in messages remain
  readable as `:name:` until available; older apps may also show this text.
- Attach up to 10 files of up to 25 MB each; they are encrypted on your
  device like messages. Drop files anywhere over the chat or message input to add
  them to the draft, with the same drop overlay as ordinary chat. Dropping does
  not send them: use Send when ready. Drops use the same count and size limits
  and are blocked while editing, while the chat is paused, or when attachments
  are switched off. Images show inline and other files are downloads.
  Tap or click an image to open the regular image popup, with zoom and download
  controls. Desktop hover also reveals the regular full-screen, open-in-new-tab
  and download actions. In the app, the popup's download action is labelled
  **Save or share media** and opens the system share panel for the decrypted image.
  A file's **Save or share** action does the same. In Android app versions that
  can save to the phone, **Download** saves the decrypted file to the phone
  (images to the gallery, other files to Downloads) and a separate **Share**
  action opens the share panel. Local image links cannot open in an external
  browser.
  Decrypted previews stay on your device and do not go through a public image proxy.
  Expandable images use the same magnifying cursor and focus outline as ordinary
  chats and Waves. The popup can move between previewable images in the same message
  as they finish loading. **Retry** fetches and decrypts a failed image again.
  An image larger than about 50 megapixels shows as a file to download
  (**Too large to preview**) instead, and only a few images load at once.
  File names are shown and saved without path separators, control or
  right-to-left override characters, and at most 120 characters long.
- Photos are cleaned on your device before they are encrypted, because the
  server only ever receives encrypted data and cannot do it for you. JPEG,
  PNG (including animated PNG), WebP and GIF images are sent without
  location, camera details and serial numbers, capture date and time,
  embedded thumbnails, comments, and XMP and IPTC data. Pixels, colour
  profiles and animation are kept unchanged, and the image keeps its
  orientation. JPEG HDR gain maps are removed with the other extra data, so
  an HDR JPEG arrives as its standard-range image. Images are recognised by
  their contents, so this also applies when the picker reports no file type.
  Every image is sent under a neutral name such as `image.jpg`. Images in
  history moved from an unencrypted DM are cleaned but keep the names they
  had there. GIFs chosen with **Add GIF** are public images and are sent
  exactly as downloaded, under their own name.
- Other images (HEIC, AVIF, TIFF and others), videos, PDFs and other files
  are sent exactly as chosen, with their embedded details and, except for
  images, their file names. An image that cannot be cleaned safely is sent
  unchanged rather than blocked.
- Attachments declaring more than one encrypted attachment can hold (25
  encrypted chunks, 25 MB) are refused without downloading anything.
  The server can switch attachments off as a kill switch; while it is off
  the attach control is disabled and chats are text only.
- Paste images (Ctrl+V or Cmd+V) into the composer to attach them, with the
  same limits as the attach control. Text copied together with an image is
  pasted into the message as well. Pasting attaches images only while the
  attach control is enabled, so not while you edit a message.
- Select **Add GIF** to search GIPHY. Searches and previews connect directly
  to GIPHY and are not end-to-end encrypted. Choosing a GIF downloads it into
  your attachments; select **Send** to send it with your message. The GIF is
  encrypted on your device, and recipients view the decrypted attachment
  without connecting to GIPHY. You can cancel a download or remove the GIF
  before sending. The same file size and attachment limits apply.
- Open a message's menu to react, reply, or edit or delete your own messages.
  On someone else's message the menu also offers **Mute on this device** (the
  same switch as in **Chat info**: the chat stops counting toward the Messages badge and shows a muted
  mark), **Block** the sender (they can't start new chats with you or add you
  to encrypted chats; chats you already share stay until you leave them),
  **Choose who can message you** (the Messages tab in Preferences) and **Report illegal or
  severe harm**.
- Search in the header looks only through messages on this device.
- **Chat info** lists members (with admin badges and their devices, each with
  the short wallet address that signed it), the safety code, report help and
  **Leave chat**. In groups, admins can add and
  remove people, make or remove admins, and rename the group.
- The timeline shows notices such as people joining, leaving or being removed,
  renames, admin changes and safety-code changes.
- When a member's device is added to or removed from the chat, every member's
  timeline names the device and shows the time. A new device's line also
  names the wallet that signed it, as in **alice added a new device:
  “Chrome on Windows”. Wallet 0x1234…abcd signed it**. Your own devices
  appear on your other devices too, as **You added a new device: …**. While
  the newest messages are shown, a screen reader announces new lines as they
  arrive, up to three at a time. The device name is the one 6529.io stores
  with the device; the wallet signature does not cover it. **Verify** on the
  line opens **Chat info** with the [safety code](#safety-code) to compare in
  person. Devices that join with a new chat or a new member get no line of
  their own.
- When this device learns that a member turned on chat protection,
  each active chat with them shows **{name} turned on chat protection**.
  If their keys change, the chat shows **{name}’s chat protection changed**.
  The time is when they enrolled. Check the change with them
  before you accept it. Reading the line does not approve a device.

### Browsing saved history

A chat opens at its newest saved messages. **Load older messages** reads the
previous part of this device's history; **Load newer messages** moves forward
again. **New messages** returns to the latest messages. Incoming messages do
not move you away from older history you are reading. When this device holds nothing
older, the button is replaced by **No older messages on this device.** Messages
from before this device joined a chat are not on it unless they are restored
from an encrypted backup.

Photos load when you approach them while scrolling. Moving away can release
them from memory; returning to a photo may download it again. This does not
remove its message or attachment keys from your saved history.

Search covers all messages saved on this device, including older messages
outside the current view. Use **Previous results** and **Next results** to
browse a long result list. Replies and search results can open that older
history. Encrypted backups also include the complete saved history.

A device catching up after being offline still needs to process the messages
it has not received yet. Opening already synced history does not repeat that
work. Keep the app open while a large import catches up.

### Safety code

The safety code in **Chat info** is the same for everyone who sees the same
chat. Compare it with the other members in person or in another app you
trust. If everyone sees the same code, everyone sees the same people and
devices in the chat. It cannot show whether each device really belongs to the
person it is listed under: that rests on [device trust](#device-trust) and the
wallets shown in **Chat info**. **Chat info** also explains the encryption
(MLS with hybrid post-quantum key exchange) and has **Mute on this device**.

### Device trust

A device's own proof is a wallet signature, and that signature does not name a
profile; 6529.io says which profile the device belongs to. So encrypted
messages use trust on first use. The first time your device sees a person (you
start or join a chat with them, or, for chats from before this check, the next
time the chat is maintained), it remembers the wallets that signed that
person's devices. Later devices of that person are added automatically only
when one of those wallets signed them and this device could check the
signature.

Your own profile is the exception: it is never trusted on first sighting.
Your other devices are added automatically only when they are signed by the
wallet this device was signed by, or by a wallet you added on this device with
**Add device**. If your profile has several wallets (for example a
consolidation) and you set up a device with another one, each device asks you
once to add the other wallet's devices.

When a member has a device signed by a wallet your device has not seen for
them, it is not added and the chat shows **{name} has a device signed by a new
wallet 0x1234…abcd.** (for your own profile: **You have a device signed by a
new wallet …**). A device whose contract-wallet signature (for example a Safe)
this device could not check shows a similar notice. **Add device** trusts that
wallet for the person and adds the device; **Ignore** keeps it out and hides
the notice. Add it only if you know whose wallet it is, for example because
they told you they set up a new one.

A revoked device is removed only when the revocation comes from that device
itself or from a device signed by a wallet trusted for its owner.

Your device has verified a member's device when it trusts the device's wallet
for that member and has checked its signature. When someone else adds a
member's new device that your device has not verified, the timeline says so.
It names who added the device and whose it is:

> alice added a new device for bob: “Chrome on Windows”. Wallet 0x1234…abcd
> signed it, and that wallet isn’t verified for bob on this device

**Chat info** marks that device **Not verified for bob on this device**.

Trust on first use cannot catch a wrong device that is already there the first
time your device sees someone. Compare safety codes and check the wallets in
**Chat info** when that matters.

For a person who has turned on chat protection, wallets no longer
decide: a device of theirs is added only once one of their devices, or their
recovery code, approved it (see
[Post-quantum device approval](#post-quantum-device-approval)).

### Banners

- **Group changes are delayed. Messages will send once the change goes
  through.** A required change (for example removing a revoked device) has not
  been accepted yet. The composer reads "Sending is paused until the group
  change goes through." Sending resumes on its own.
- **Messages aren’t sending right now. We’ll keep retrying, and you can keep
  writing.** Sending has failed for about 20 seconds while the chat itself is
  fine (for example the delivery service is overloaded). The composer stays
  available, and what you type is kept. New messages stay pending (see
  [Message states](#message-states)) and go out in order once a retry
  succeeds; retries continue every few seconds.
- **Security check needed: this device may not see the same chat as everyone
  else.** Members may be seeing different versions of the chat. Compare
  safety codes before sharing anything sensitive.
- **Restored from your backup. New messages appear here once someone in this
  chat adds this device.** The chat came from your encrypted backup and is
  read-only until a member's device adds this device (this happens
  automatically when the other people in the chat are online).
- **This chat is paused because of an invalid change.** A change failed
  validation, so the chat stops. Select **Start a new encrypted chat with the
  same people** to continue in a fresh chat.

### Message states

- **Sending…**: not yet delivered. After about 10 seconds without a
  connection it reads **Waiting for connection. Will keep trying.**
- **This message couldn’t be sent.**: the delivery service refused it. A
  banner above the composer offers **Edit and resend**.
- **(edited)**: changed by its sender.
- **Message deleted**: removed by its sender.
- **Couldn’t decrypt this message**: this device could not read it; ask the
  sender to send it again.
- **Signature not verified**: the sender's signature did not check out.
- **Sender’s device signature verified** appears in the message actions menu
  for verified messages received from other participants.

## Devices

Preferences → **Devices & security** (`/preferences?tab=security`; the old
`/messages/encrypted/devices` and `?tab=devices` links lead there) lists every
device of your profile once, whether it can sign posts, read encrypted DMs or
both. The encrypted inbox header's **Devices & security** button (**Security**
on phones) opens it, and opening the tab starts encrypted messages in that
browser so backup can show.

- **This device** appears first with its permissions, **Active now**, the
  expiry date and the wallet. A dashed chip marks each missing permission,
  for example **Encrypted DMs off**. Select **Turn on** to enable it.
  If you enabled Signed Posts and encrypted DMs separately in this browser,
  revoking the browser ends both permissions when encrypted messages run here.
  If another device holds the signing permission this browser uses, revoking
  this browser leaves that permission in place. The card names the device to
  revoke and explains that revoking it also ends its encrypted DMs.
- **Other devices** shows each device's permissions, setup date, last
  activity and expiry date. **Authorized from** shows where you granted
  signing permission, for example 6529.io. The row warns you if the browser
  couldn't check the wallet signature.
- **Earlier setups of this browser** groups devices with the same name as this
  browser that haven't been active since it was set up, usually this browser
  before it lost its saved keys. **Clean up…** lists them with their dates,
  all selected, and revokes the ones that stay selected; one that only
  becomes eligible while it's open is listed unselected. With encrypted
  messages on in this browser, it warns that each selected device with
  encrypted DMs deletes the encrypted chats saved on it once it confirms
  the revocation. A selected device that changes while it runs, or stops
  being an earlier setup while it still has access, isn't revoked: the
  dialog names it and stays open for a new confirm. If encrypted messages
  start or stop in this browser meanwhile, the rest wait for a new confirm
  too.
- **Revoked or expired in the last 30 days** stays collapsed to one line;
  expanded, each ended device is one row.
- **What these permissions mean** explains both permissions.

Open the three-dot menu beside a device’s name to see the available actions.
This works for this browser, other devices and earlier setups. **Rename**
changes the name across your devices.

**Revoke** asks first, naming the device, what stops and what happens to the
encrypted chats saved on it; posts it signed stay verifiable. If the device
changes while the dialog is open (for example its encrypted DMs are linked
meanwhile), confirming revokes nothing: the dialog shows what will stop now
and asks you to confirm again. If the device can't be revoked from here when
you confirm (for example while the device list reloads), the dialog says so
and stays open. A revoke deletes encrypted chats only when encrypted messages
run in the browser you revoke from, which signs it: a revoke of a device whose
encrypted DMs are on another device says that device keeps its chats, and one
this browser can't sign never deletes anything here. When this browser's own
encrypted device was revoked that way, a notice says its encrypted chats are
still saved in this browser and offers **Remove this browser’s encrypted
data**, which asks first and removes them only while that device is still the
one saved here. Revoking this device opens its own
**Revoke this browser?** dialog: it names the browser you're using, says what
stops, and with backup on says that only messages included in your last
backup can be restored. With backup off it warns
that the encrypted chats in this browser can't be restored afterwards and
offers **Set up backup first**. Revoked with encrypted messages running here,
it removes its encrypted messages and keys from this browser right away and
shows the card to turn encrypted messages on again; revoked without them, it
says the chats stay and offers their removal afterwards. Your device's data is removed only when
the revocation verifies on it (it came from that device, or from a device of
yours this device trusts). If 6529.io lists this device as revoked but the
revocation can't be confirmed, the device stops sending and receiving
encrypted messages, keeps everything saved on it, and stays stopped (also after
a reload) until you act; the card to turn them on says so. Turning them on
again checks once more. To use them on that browser again, select **Remove
encrypted messages from this browser** on that card (or at sign-out) and turn
them on again; that deletes the history saved there, which only an encrypted
backup can restore. A device that already pinned one of your other wallets
before this check existed still accepts a revocation signed by a device of that
wallet. A new device is named after its
browser or app and OS family (for example "Chrome on Windows" or "6529 Mobile on
iPhone"); devices added earlier keep their name. A profile can have up to 10
active devices; at the limit, the new device lists the profile's devices and
asks you to revoke one from a device you already use, then turn it on.

A device of yours signed by a wallet this device has not added shows **Not
added on this device** with the signing wallet and **Add device**. Until you
add it, this device does not add it to your encrypted chats (your chats show
the same notice with **Add device** and **Ignore**). Adding it trusts that
wallet for your profile on this device, so other devices signed by it are
added too.

When you authorize another device, the app can show a security alert on your
other devices. The alert names the new device and the permissions it gained.
A device set up for both Encrypted DMs and Signed Posts has one alert, which
can appear in either Encrypted DMs or Waves. Choose **This was me** once to
clear it across your devices as they refresh, or **Revoke access** if you
do not recognize it. Your own device changes are not repeated in each chat's
timeline. On **Devices & security** the alert
also shows at the top of the tab, and the same device is marked **New** in
the list until it's answered.

## Encrypted backup

The **Encrypted backup** card comes first on **Devices & security**. Its pill
reads **On**, **Off**, **Backing up**, **Didn't finish** (an upload stopped;
**Try again** carries on with the same backup and code), **Not on this
device** (a backup from another device exists), **Unknown** or **Not
available**, and the tab shows an
amber dot while backup is off. With backup off the card explains the risk and
the three steps, with **Set up backup**. Until encrypted messages run in this
browser it says why instead: loading, open in another tab (**Use here**),
couldn't start (**Try again**), unsupported browser, or that encrypted DMs need
turning on first (with the one **Turn on** button on the **This device** card).
Backup keeps an encrypted copy of your message history so you can restore it on
a new device.

- **Set up backup** guides you through four steps:
  1. **Back up your encrypted messages** says why and what the code does.
  2. **Save your recovery code** shows it once, in 14 numbered groups of 4
     letters and numbers. **Continue** unlocks after **Copy code**, **Download
     as text file** or **I wrote it down on paper instead**.
  3. **Check your saved code** asks for two random groups (or **Paste the
     whole code instead**), checked in your browser with nothing sent. Case,
     spaces and dashes don't matter, and O/0 and I/L are treated alike. A
     wrong group is named; after three misses it suggests saving the code
     again, and **See the code again** goes back. **Turn on backup** creates
     the backup.
  4. **Backing up your messages** shows progress. You can close the dialog:
     the upload keeps going while 6529 stays open in that tab, and the card
     shows the same progress. It ends with **Backup is on** and how many chats
     and messages it holds, only once the new backup is active and fully
     uploaded; if the upload needs another run, progress stays until that run
     succeeds. If the upload stops, **Backup didn't finish**
     offers **Try again**; the same code keeps working and the upload carries
     on from where it stopped with the same backup (it also retries by
     itself, and the dialog and card follow that retry). If the backup was
     replaced or turned off on another device
     meanwhile, it offers **Restore messages** or **Turn on backup** instead.

  Closing the dialog before step 3 turns nothing on and discards the code.
  **Replace recovery code** uses the same steps, starting with **Replace your
  recovery code**.

- What is backed up: messages you have on this device (text, edits,
  deletions, reactions, notices), the chat names and members needed to show
  them, references to attachments with their keys, and the pins saved on
  this device. A fresh device restores this inbox state with the backup
  and joins chats using its own encryption keys.
- Backups are incremental: after a change the device uploads only what
  changed, about 30 seconds later. **Back up now** uploads immediately and
  then shows "Backup is up to date." in the status line for a few seconds.
  The section shows when the device last backed up, how many chats and
  messages this device has in the backup, and how much of the 256 MB backup
  storage is used (in kB below 1 MB). While an upload runs it shows progress
  and asks you to keep 6529 open in that tab. If an upload needs another run
  (another device wrote to the backup at the same moment, or messages
  arrived while it uploaded and keep arriving), it keeps showing progress
  until that run succeeds, never "up to date"; the setup and replacement
  dialogs likewise say **Backup is on** only then. Messages that arrive
  during an upload are included before it reports up to date. A failed
  upload shows its error and is retried about 5 minutes later. Removing
  encrypted messages at sign-out first stops new messages coming in, then
  updates the backup, so everything removed is in it.
- Reminders while backup is off (or a backup from another device isn't
  restored here):
  - turning on encrypted DMs ends with **One more step: back up your
    messages** (or restore), with **Set up backup** and **Later**;
  - the encrypted inbox shows **Back up your encrypted messages** with **Set
    up backup** and **Remind me in 7 days**, then **Remind me in 30 days**.
    It never blocks reading or sending, and comes back if the browser
    clears its data;
  - the avatar shield turns amber and **Encrypted backup** reads **off** or
    **not restored here**;
  - the **Devices & security** tab shows an amber dot;
  - signing out with encrypted messages in this browser says chats removed
    here can't be restored, with **Set up backup first**; while a backup
    from another device exists, it says that backup doesn't include this
    browser, so messages only here may be lost, with **Restore messages**.

  **Set up backup** in any of them opens Devices & security and starts the
  steps (or **Restore messages** when a backup exists).

- 6529 stores only encrypted data. It cannot read your messages, contact
  list or chat names, and cannot recover your recovery code. It can see that
  you have a backup, its size and when it changes.
- **Restore messages** appears on a device that has encrypted messages turned
  on while a backup from another device exists. Enter the recovery code
  (spaces, dashes and lowercase are fine). A mistyped code says
  "That doesn't look like a recovery code"; a valid code that belongs to
  another backup says "That recovery code doesn't open this backup" and
  restores nothing. Restored chats show **From backup** in the list and are
  read-only until someone in the chat adds this device; then new messages
  continue below the restored ones. After a restore the device also keeps the
  same backup up to date.
- **Lost your recovery code?** sits next to **Restore messages**. It first asks
  **Start a new backup without restoring?**: starting over deletes the
  existing backup, including messages that aren't on this browser, and can't
  be undone. Only **Delete old backup and start over** shows a new code.
- The backup's encrypted pieces are linked in order, so 6529 cannot reorder,
  replay or remove pieces from the middle of your history. If the restore
  finds a piece missing, out of place or altered, it says "Part of the backup
  couldn’t be read. Nothing was restored." and imports nothing. If two
  devices back up at exactly the same moment, the next backup run uploads a
  fresh full copy and removes the overlapping pieces; a restore attempted in
  between also stops without importing anything.
- **Replace recovery code** shows a new code and uploads a fresh copy of
  your history from this browser. Once the upload finishes, the old code
  can't open that new backup. Keep the code you used to turn on chat
  protection. That code can still approve devices. Messages missing from
  this browser stay out of the new backup. When you revoke a device after the
  backup was set up, the section shows **Replace your recovery code**: if that
  device ever restored the backup, it may still hold its key. One device is
  named; several (for example after a clean-up) are counted in one warning,
  with one **Replace recovery code** action.
- **Turn off backup** appears at the top of the **Encrypted backup** card. After confirmation, it deletes the encrypted backup from 6529. Messages stay on your devices. Keep the original chat protection code. You can still use it to approve devices.
- Attachments themselves are not copied into the backup. A restored
  attachment downloads only after this device has been added back to the
  chat, and only while the encrypted file is still stored (one year).
- Only one recovery method exists today (the recovery code). Passkeys and
  other methods may come later.

## Post-quantum device approval

A device joins your encrypted chats on a wallet signature. Whoever can forge
one, for example with a quantum computer that breaks wallet keys (secp256k1),
can add their own device to every chat you are in. Chat protection
closes that gap for your identity. Once it is on, a new device of yours needs
an approval from one of your devices, or from your recovery code. That
approval is a post-quantum signature (SLH-DSA-SHAKE-128s, FIPS 205), and your
other devices and your chat partners trust the new device only with it.
6529.io keeps the approvals, and every device checks them itself before it
adds a device to a chat. You can turn on protection when 6529.io opens
enrolment. If enrolment pauses, protected identities keep their approval,
recovery and device removal options. Your contacts still see key changes.

Two kinds of key sign the approvals. The root key is derived from the 32-byte
secret behind your encrypted backup's recovery code; it is never stored and
exists only while you type the code. Each device also makes its own approval
key and keeps it in the browser, encrypted like its message keys. 6529.io
receives only the public halves and their hashes.

### Turning it on

In **Devices & security** or the encrypted inbox, select **Request
protection**. Before you start, 6529.io must be able to verify that your
primary wallet has stayed the same for at least 48 hours. This applies
even when you plan to confirm on a different device.

You need one other way to confirm.

- Use another device registered for encrypted chats at least 48 hours
  before the request.
- Or use a different wallet if 6529.io can verify that the wallets linked
  to your identity stayed the same for at least 48 hours before the
  request. Removing and adding a wallet starts this period again.
  A gap in the record also restarts it.

A contract wallet can cancel a request, but it can't acknowledge or
confirm one. If your primary wallet is a contract wallet, use another
device. Signing in again with your primary wallet doesn't count.

1. Enter your recovery code. If you don't have a backup yet, follow
   [Encrypted backup](#encrypted-backup) first. Your device checks the code
   locally. Keep this code even if you later replace your backup.
2. In **Confirm your devices**, check only devices you recognize. If the
   list changes, review it again. New arrivals start unchecked.
3. Select **Sign request in wallet**. Your primary wallet signs the proposed
   keys, then signs a request for the same device, key and backup. The
   request leaves protection off. It doesn't publish a new key to your
   contacts, approve other devices or revoke unchecked devices.
   Your existing devices and wallets get a notice when the request starts
   and when someone signs for it. Your chat partners don't get that notice.
4. On the device you used, look for **You started this request on this
   device**. This device saves the request ID when 6529.io accepts the
   request. If you didn't start it, cancel it. A device that can't verify
   a request made in its name shows a warning instead of a code. Select
   **Refresh request** to check again. You can still cancel if you're eligible.
5. Open the encrypted inbox or **Devices & security** and check the request.
   Choose the instructions for the device you're using.

   - **On the starting device with another eligible wallet**, check that
     this is the request you made and the wallet you want to use. You can
     sign for the notice here. There's no second screen to compare.
   - **On another device**, check the name of the requesting device and
     when you added it. The notice tells you if it isn't in your device
     list. If this device started an earlier request, you can still use
     it to review a new one started elsewhere.
     Use the primary wallet on the starting device to see the
     reference code. Compare all 12 digits with that screen. Matching
     codes on two other devices don't prove you made the request.
     If you don't recognize the device or can't match the codes, cancel.

   Expand **Details** to see the full request ID, device key, protection
   key fingerprint, backup ID and wallets.
6. If the request is yours and the checks pass, check the box and sign for
   the notice. This starts a separate 48-hour wait. More than 48 hours
   must remain before the request expires when you sign for it.
7. After 48 hours, use **Refresh request** and confirm with the same device
   or wallet that signed the receipt. The wait never turns on protection by
   itself. Check **Devices & security** for the current status. Approve
   other devices separately with their codes.

An existing wallet or device can cancel the request, even during a pause.
A request expires seven days after it starts. Without a signed receipt
and a separate confirmation, nothing changes. A change to your primary
wallet or the wallets on your identity freezes the request, even if you
undo the change. Revoking any device that was active when the request
started also freezes it. Review the details again and start a new request.
You can start one request per 24 hours and up to three in 30 days.

Older servers and older builds of 6529 Desktop can't start the new flow.
Existing protection, recovery, approval and device removal still work
during a pause. If you lose every approved device and the recovery code
you used to turn on protection, you can no longer approve a new device.
Neither your wallet nor a 6529 administrator can reset protection.

### Approving a new device

A device you set up after that (with a wallet signature, as before) stays out
of every chat until it is approved. In its encrypted inbox, **Approve this
device** shows a 12-character code in three groups, such as `7K2M-QX9D-4HTR`.
It says "Open 6529.io on a device you already have and enter this code." The
**Chat protection** card on that device reads **Waiting for approval**
and shows the same code.

On a device you already have, the encrypted inbox shows **A new device wants
to join your chats:** with the new device's name, kind and how long ago it
was set up. Its row on **Devices & security** reads **Waiting for
approval**. Type the code (dashes, spaces and lowercase are fine; O reads as
0 and I or L as 1) and select **Approve**; signing takes a few seconds. The
approving device signs only for the waiting device whose code matches. The
code is computed from that device's keys as 6529.io lists them, so keys
changed on the server give a different code and nothing matches. A wrong
code says "None of your new devices shows that code." A device that can't
approve (for example one still waiting for approval itself) says to approve
from another device, or with the recovery code on the new device.

**Use your recovery code instead** on the new device approves it with the
root key, when no other device is at hand. It needs the code you had when you
turned protection on: replacing the backup's recovery code later does not
change the root key, so keep the earlier code as well. A different code says
so and approves nothing.

Other devices you kept can receive messages. Before one can approve
another device, confirm its code on a device you already trust. Its
**Chat protection** card says "Finish setting up this
device: enter this code on another of your devices." with its code; on a
device that can approve, the card lists it as **Finish setting up
{device}: enter the code it shows.** with a code field. Approving that code
binds its approval key. The 12-character code represents 60 bits. Read
it directly from the device you are setting up. If its listed key differs
from its local key, that device shows a warning and cannot approve devices.
Check your device list from another device you trust.

While a device waits for approval it can't revoke an approved device:
**Devices & security** shows "This device can’t revoke an approved device
until it is approved itself." in place of **Revoke**, and 6529.io refuses
such a revocation too.

Approvals last 180 days. Any of your devices that can approve renews each of
your devices' approvals in its last 14 days, with no prompt and naming the
same approval key as before. It signs in a background worker that the
browser runs beside the page. Where that worker can't run, nothing is
signed in the background: the card says "This browser can’t sign approvals
in the background, so some wait for you." with **Sign now**, which signs
them in the page (the page pauses for about 2 seconds for each).

### The cutoff

6529.io sets a cutoff date. Until then no date shows. Each device keeps
the earliest date it has seen, including any earlier date it saw for a
specific contact. A later or missing date cannot move it back.
From the cutoff, no device of a person who hasn't turned protection on can
be added to an encrypted chat. None of their devices joins a chat created
from then on, and no new device of theirs joins any chat. Their devices
already in a chat stay. Turning it on after the cutoff remains possible,
but then each chat partner accepts it once on each of their devices.

A device does not yet learn a person's key from the chats it shares with
them: that comes in a release before the cutoff. Until then a key turned on
after the cutoff or a key that differs from a saved one needs that
one-time acceptance from every chat partner, existing partners included.

### What chat partners see

Nothing, for a device approved under a key their device already knows: it is
added as before, and the timeline notes the new device. Otherwise the chat
shows one of these banners, once per person:

- **Waiting for {name} to approve their new device on one of their other
  devices.** The device stays out until they approve it; there is nothing to
  do here.
- **{name}’s chat protection changed.** Their listed key differs
  from the one your device saved. Separate warnings cover a request after
  the cutoff and a wallet this device hadn't seen for them.
  Check the change with them in person or in another app.
  Accept only if they confirm it. **Accept** trusts the exact key you
  saw on this device and adds their approved devices. If the key changed
  again, you see a warning and your device trusts neither new key.
  **Ignore** hides the warning and keeps their devices out until their key
  changes again. The banner appears in every chat with them and under the
  member list, even when all their devices have joined. It also appears
  when you pick them in **New message** or **Add people**.
- **{name}’s new device can’t join this chat.** After the cutoff, ask
  them to turn on chat protection in **Devices & security**.

Your device can save someone's first key automatically if they turned on
protection before the cutoff and used a wallet your device trusts for
them. If your device already knows some of their wallets, it trusts only
those wallets for this check. Any other wallet needs your **Accept**.
If it knows none yet, any of their wallets counts. Your device checks
the key before saving the wallets of a new contact.
Once your device saves their key, wallet signatures alone stop counting and
their banners offer no **Add device**. That holds even when 6529.io stops
answering about device approval, as an older server does, or has not
answered yet after a reload. Then none of that person's devices is added,
and the earliest cutoff your device saw still applies.
A person whose listed protection doesn't carry a valid wallet signature
has no device added at all.

Your devices also ask you to check if you turned on protection elsewhere
after the cutoff or if the listed key differs from the one they saved.
The encrypted inbox and the card show **Check your chat protection**.
Accept only a change you made on another device.

### Limits of protection

Message signatures inside a chat still use Ed25519. Keep the code you used
to turn on protection even if you change your backup code. Recovery
checks the original root. It does not ask you to review each device
or the control key in the record.

Revocation relies on the server's timestamps for approvals and removals.
A dishonest server can misstate their order and make an approval from
a compromised device appear to predate its removal. Removing a device
cannot recall messages it has already received.

The SLH-DSA code in the browser (RustCrypto `slh-dsa` 0.2.0,
compiled to WebAssembly) and on the server (`@noble/post-quantum` 0.7.1) has
not been independently audited; the two check each other's signatures. The
component tests cover these screens with a stand-in engine, and the engine
tests run enrolment and approval against a local stand-in for the 6529.io
API.

## Notifications

- Encrypted chats catch up when you return to the mobile app, reconnect, or
  enter encrypted messages. Returning to a browser tab after a longer absence
  also checks for missed messages. You do not need to reload or tap a push.
- Unread and mention counts appear on encrypted chats and count toward the
  Messages badge.
- **Read sync across your own devices.** Reading an encrypted chat on one of
  your devices marks it read on your other devices too, usually within a
  minute. Your devices share read positions through a hidden encrypted chat
  that only your own devices are in; 6529 cannot read it. A device joins once
  it runs the current version and its wallet is trusted on your other devices
  (see [Device trust](#device-trust)); a device added very recently can take a
  few minutes longer. Encrypted backups include read positions, so a restore
  brings them back. The bell and app-icon badge work as before.
- Phone message pushes use title **New encrypted message** and body
  **Open 6529 Mobile to view** in production or **Open 6529 Staging to view**
  on staging. Invitation pushes say that you were added to an encrypted chat.
  Pushes carry no sender, chat name or message text, and open
  `/messages`. The phone refreshes the encrypted chat list and
  stays there so the recipient can choose which chat to open.
- 6529 Desktop shows a local notification, "New encrypted message", when a
  chat gets a message from someone else, unless the chat is muted or open in
  the focused window. Like phone push it names no sender, chat or text.
  Selecting it opens that chat. It is raised on the computer from the chats
  the app already decrypted, so nothing about the chat leaves the device.
  Chats that already had unread messages when the app started and imported
  history do not notify. Incoming messages can notify while an outgoing
  message is still pending, including when older history is being viewed.

## In 6529 Mobile and 6529 Desktop

- **Turning it on.** Supported apps use the same permission-aware setup card as
  the website. Direct wallet setup uses an app grant (EIP-712 typed data) where
  supported; encryption-only setup uses its own encryption grant. Alternatively,
  source-browser-approved [connection sharing](#setup-through-connection-sharing)
  signs in and enrolls the receiving app without connecting a wallet there.
  Ordinary app sign-in alone does not grant these permissions. Secure setup
  requires a compatible Desktop or Mobile build with cryptographic support.

- **Phones.** 6529 Mobile needs iOS 16.4 or later (earlier iOS versions cannot
  run the current site at all) or a current Android System WebView. Signed
  messages additionally need iOS 17 or later. Keys and history live in the
  app's own storage, which iOS and Android keep until the app is deleted;
  unlike Safari, the app is not subject to the 7-day storage limit.
- **Desktop.** 6529 Desktop keeps keys and history in the app's storage for
  its local address; it reuses the same local port on every start, so the
  device survives restarts.
- **Wallets.** App wallets sign inside the app. WalletConnect wallets get a
  typed-data (`eth_signTypedData_v4`) request in the wallet app.

## Reporting

Reporting is for illegal or severe harm only: child sexual abuse material, a
credible threat of violence, intimate images shared without consent, or
doxxing (exposed personal data). The dialog requires one of these and explains
what is shared:

- Only the selected message is shared, with proof that its sender's device sent
  it. Under **What this report sends** the dialog shows that message's text
  and attachment names.
- For an edited message, the report sends the edited version you see. The
  original goes along only if you tick **Also send the original message**.
  An edit changes only the text, so attachments belong to the original and
  are shared only with it.
- It goes to 6529's moderators, who review it in the **Encrypted reports** tab
  of WatchTower (`/content-moderation/encrypted-reports`). It never goes to
  wave moderators or to an AI service.
- Nothing else in the conversation is revealed.

Everything else is handled with blocking, muting and the "who can message you"
setting. Reports are kept for 180 days unless a moderator places them on
hold.

## Unencrypted direct messages

Quick Chat hides this migration notice and its actions. Use **Open conversation**
to access them in the full DM view. Old conversations still become read-only
when an encrypted equivalent exists, or when unencrypted DMs close.

Direct messages started before encrypted chats are stored by 6529 in plain
text. The full view of each conversation shows a notice above the message box:
**Not end-to-end encrypted. 6529 deletes this history from its servers on
Dec 1, 2026 unless legally required to keep it.** (the date follows
your language settings). The notice
offers:

- **Export history**: reads every message you can see in the conversation
  and downloads it from your browser as a readable page (HTML) or as data
  (JSON). Images and files are listed as links, which stop working on the
  deletion date. The file is made on your device and is not encrypted.
- **Start encrypted chat**: opens a new encrypted chat with the same people.
- **Open encrypted chat** and **Move history**, once an encrypted chat with
  exactly the same people exists on this device. **Move history** copies the
  messages you can see, oldest first, into that chat, with their images and
  files when they can be moved. Each copied message shows its original
  author and time with the label **Imported, not verified** and **Moved by**
  the member who moved it: 6529 held these messages unencrypted, so the
  encrypted chat cannot prove who wrote them. The author is named from the
  chat's members; one who is not a member shows as **Unknown**, and the
  original time is never shown as later than the move. The timeline's day
  dividers also follow the original time, so moved messages sit under the day
  they were first sent; they keep the order in which they were moved.
  Keep the page open while it runs; you can stop and continue later, and
  nothing is copied twice, even if another member also moves the history.
  Copied messages reach only the people and devices in the encrypted chat at
  that time, and do not notify anyone. They appear in their original order,
  after anything already sent in the encrypted chat.

The conversation becomes read-only once an encrypted chat with the same
people exists on your device; new messages go to the encrypted chat. From
1 December 2026 every unencrypted conversation is closed and its history is
deleted from 6529's servers, except anything 6529 is legally required to
keep. Closed conversations then disappear from the app: the messages list
shows only encrypted chats, with no **Direct messages** heading or rows for
the old ones, no unread count is kept for them, and Quick Chat (which only
listed unencrypted DMs) is no longer offered. An old link to one opens only
the closed notice, with no messages; a link to one of its messages closes
at once. Notifications that someone started a DM with you, or about
messages in an old DM, are no longer shown, and message search no longer
offers old DMs. Copies 6529 cannot recall stay where they are: your own
exports, push notification previews already delivered to phones, and
attachments that were published to public IPFS.

Encrypted uploads are limited per day, so moving a long history with many
images may pause; continue the next day to move the rest. If your space for
encrypted images and files is full, it also pauses, and offers **Continue
without images**. Images and files too large for one encrypted attachment
(about 25 MB) are listed as too large to move.

## Limitations / Notes

- Without encrypted backup a new device sees only messages sent after it
  joins a chat. With backup on, restore past history with the recovery code.
- Losing every device and the recovery code loses the history; 6529 cannot
  recover it.
- Retention on the delivery service is limited (messages 90 days); history
  lives on your devices.
- Search is local to the device.
- Moved history is labelled as imported and is not verified. Members and
  devices that join the encrypted chat later do not see it.

## Troubleshooting

- **Sign in again to continue**: the server rejected this browser's sign-in.
  Select **Sign in again** to restore the session, then encrypted messages
  restart. This keeps the device's local chats and keys.
- **Messages** shows placeholder rows while this device checks for chats.
  On desktop, opening a chat or **New message** keeps the inbox in place.
  Only the right pane shows placeholders while it loads. Phones show one
  screen at a time. You can open available chats as others sync in the
  background.
- **No encrypted chats available on this device yet** means a trusted device
  needs to add this device to a chat. Select **Check device setup** to review
  your devices or **Check again** to look for an invitation. Chats appear as
  invitations arrive.
- **No encrypted chats yet** means the check found no chats. Select
  **New message** to start one. If the check stalls or fails, select
  **Try again**.
- **Encrypted messages couldn’t start**: select **Try again**. The error code
  under the message helps the team diagnose staging issues.
- **Chat not found on this device**: devices only receive chats they were
  added to. Open the chat on a device that was in it, or ask a member to add
  your new device (it is added automatically after you turn it on).
- **This conversation moved to stronger encryption**: the chat is read-only.
  Select **Continue the conversation** (direct message) or **Start again with
  the same members** (group); see
  [Moving to stronger encryption](#moving-to-stronger-encryption).
- **You cancelled the signature**: select the button again and approve the
  wallet signature.
- **That recovery code doesn't open this backup**: the code is from an older
  backup or another profile. Use the code shown when backup was last turned
  on or when the current recovery code was created.
- **Backup was turned off or replaced on another device**: restore with the
  current recovery code to back up this device too, or start a new backup.
- **Your backup storage is full**: select **Replace recovery code** to
  replace the backup with a compact copy.
- **Too many devices**: revoke a device you no longer use, then select
  **Turn on this device**.
- **Encrypted messages are open in another tab.**: select **Use here** to move
  them to this tab, or keep using the other tab.

## Setup through connection sharing

In the browser account menu, open **Connect Device**. Confirm the avatar,
handle and full wallet address, then select **6529 Mobile**, **6529 Desktop**,
or **6529 Desktop Classic**.
Choose **Connect only** for an additional signed-in app session, or
**Connect with Post Signing & DM Encryption** to approve those permissions too.
The source browser does not need encryption enabled on itself to approve the
receiving app. Proxy sessions cannot authorize secure setup.

For desktop secure setup, approve the wallet signature in the browser and open
the private link in the selected app. **6529 Desktop** uses a connection code
from 6529.io. **6529 Desktop Classic** requires v0.4.1 or later for secure setup.

For Mobile secure setup, approve the wallet signature in the browser, then scan
one QR or open its private link in the receiving app. The regular **Scan QR Code**
flow accepts it; you do not have to start from the encryption page. A device
camera can hand the link to the app when its link handler supports that URL.
If you use **Scan Connection QR** from the upgrade prompt, a valid scan closes
the prompt and opens the incoming connection for approval.
The receiving screen identifies the account and lists **Signed Posts** and
**Encrypted DMs** above **Accept and enable both**. A Connect-only link keeps
**Accept connection** and does not list or enable these permissions.

One secure link signs in and enrolls the app; a second connection-only scan is
unnecessary. Generating or viewing a QR does not register an active device.
Registration happens when the receiving app accepts and completes setup.

After a successful acceptance, the receiving app opens Home. A new device
may still be registering for Encrypted DMs. If secure setup fails after
sign-in, the app keeps you signed in and shows how to try again with a fresh
secure link. You can choose **Take me home** from that screen.

The Mobile QR fills the available width. Below it, the link field has a copy
icon and separate refresh icon. **Back** returns to the app and connection
choices. Connect-only refresh creates a new code directly; secure refresh clears
the old displayed link, returns to the signing state and requests a fresh wallet
signature. The dialog changes height smoothly, with scrolling for short screens.
The Desktop handoff uses the 6529 logo and **Open in 6529 Desktop Classic**
with the same link controls.

Links expire shortly and work once. Use them only on a device you own. Existing
source keys and history are not copied. Working keys and registered encrypted
history already on the receiving app are preserved. A new device needs an
encrypted-backup restoration for past history and must join a chat for future
messages. If sign-in succeeds but setup fails, the app reports that distinction
and asks for a new link; it does not claim the permissions are enabled.

## Encrypted in-app notifications and device status

Encrypted messages create entries in the bell inbox and Notifications feed,
including on authenticated devices without local encryption keys. These follow
the existing **Direct messages and wave activity** notification preference; there
is no additional encrypted-message setting and no 60-second in-app cooldown.
Phone push throttling is separate. Deploying notification support does not
backfill entries for messages whose notifications were never created.

When the sender is known, the row uses the usual clickable avatar, handle,
level and applicable badges. An older entry without sender details uses a lock
and **New encrypted message**. The server entry may store sender identity, an
opaque chat identifier and the exact message sequence, never the plaintext.

A ready device previews that exact message only if it exists and can be read in
its local history. The preview retains a lock indicator. Without setup the
entry offers **Set up Encrypted DMs**; with setup but without that message it
offers **Open encrypted chat**. Enabling encryption on a new device does not
make earlier history available there. Old notifications without an exact message
reference also remain generic. Opening an unavailable chat can show **Chat not
found on this device**; use an existing device or restore an encrypted backup.

The avatar shield and its status text describe this device, not all your devices.
Green means both permissions are on with no renewal due; amber means a permission
is missing or renewal is due; neutral covers off, unavailable or unresolved states.
The desktop account tooltip combines wallet-connection status with **Signed Posts**
and **Encrypted DMs**, with bold on/off states and expiry detail when due. It
opens after a short hover delay. Mobile prints the same information in its
sidepanel: a connection indicator on its own row, then a shield beside permission
states above the TDH information. Connected-profile avatars also show appropriately
sized shields. A disconnected wallet does not by itself disable stored grants.

See [Wallet and Account Controls](navigation/feature-wallet-account-controls.md)
and [Notifications Feed](notifications/feature-notifications-feed.md).

## Touch shortcuts

On a touch layout, swipe left on an available message to start a reply on release.
Reverse below the reply threshold before release, or release a short swipe, to
leave the composer unchanged. Message timestamps and the visible message-actions
menu remain available. Pending, unsent, deleted and unreadable messages, notices,
and read-only conversations do not offer swipe to reply. Links, media controls and text selection keep their own interactions.

In the native app, swipe right across a chat to return to **Messages**.
Reverse below the gesture threshold before release to cancel the return.
Vertical scrolling and multi-touch do not trigger the shortcut. Reduced motion removes the added
settling animation.
