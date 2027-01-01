# Network Museum

## Overview

The 6529 Network Museum at `/museum/network` collects art chosen by the 6529
Network. The catalogue is computed from the verified records of the
6529 Provenance registry, an on-chain record of the Museum's works, artists,
acquisitions, decisions and texts. The registry is a contract on Ethereum
mainnet. The site reads it at request time and keeps what it read for up to
ten minutes, so a new registry release appears without a deploy.

From the home page, open Alexandria at /museum/network/alexandria after Figures. Alexandria aims to give anyone a way to check which digital files already existed by a given date. The page explains the proposed Bitcoin and Ethereum publication process and how each subsequent Alexandria card would cite the previous card’s work. The trial receipts establish Bitcoin timestamps only. The still comes from the opening frame of Tito Jankowski’s Meme Card #593. Select it to open the card. Latest updates shows the five newest changes on the main branch of the Alexandria repository and checks for new work every two minutes while the tab is active. Pause or resume updates with the button next to the heading. Full history on GitHub remains available if the feed is offline. Search 2,838 proposed collections by name, custodian or number. To check a file, choose it on your device or paste its SHA-256 fingerprint. A match identifies an entry in a trial list. The file stays in the browser. The initiative uses a dated copy of the public Alexandria research, separate from the Museum registry.

The Museum menu has **Collection**, **Artists**, **Acquisitions**,
**Decisions**, **Essays** and **About**, plus search: a search box in the
header on wide screens, and a **Search** link at the end of the menu below
1024 px.

| Page                                 | Address                                |
| ------------------------------------ | -------------------------------------- |
| Home                                 | `/museum/network`                      |
| Collection (all works, with filters) | `/museum/network/collection`           |
| Work                                 | `/museum/network/works/[work-id]`      |
| Artists, A to Z                      | `/museum/network/artists`              |
| Artist                               | `/museum/network/artists/[slug]`       |
| Organization                         | `/museum/network/organizations/[slug]` |
| Series                               | `/museum/network/series/[slug]`        |
| Acquisitions                         | `/museum/network/acquisitions`         |
| Acquisition                          | `/museum/network/acquisitions/[slug]`  |
| Decisions, newest first              | `/museum/network/decisions`            |
| Decision                             | `/museum/network/decisions/[id]`       |
| Policy (once a decision adopts it)   | `/museum/network/policies/[slug]`      |
| Essays                               | `/museum/network/essays`               |
| Essay                                | `/museum/network/essays/[slug]`        |
| About                                | `/museum/network/about`                |
| About text (founding note, standard) | `/museum/network/about/[slug]`         |
| Standards                            | `/museum/network/about/standards`      |
| Questions                            | `/museum/network/faq`                  |
| Search                               | `/museum/network/search`               |

**About** opens on the idea of the Museum, the museum of the network, in seven
short sections. The invitation to take part follows as a pull quote. Below it,
in smaller type, comes the practical layer: the Collection today, how works
come in, taking part, using the images, checking the records, how the Museum
works, and corrections. The Collection today gives live counts from the
registry, each linked to its page, and, while any work is coming, a sentence on
what Coming means. The counts and "How the Museum works" need the registry, and
are left out when it cannot be read.

The page's words come from the About statement in the records,
`docs/the-museum-of-the-network.md`, found by that path or by its slug,
`the-museum-of-the-network`. The page reads its title, opening and sections
from the Markdown. The quote that ends the idea becomes the pull quote, and
the sections after the `---` rule form the practical layer.
The live parts go where the draft in the site's messages has them. The signers
follow the words of the section on custody, headed "Held for the network,
forever" or "Held for the network", and the counts come first in the practical
layer. "How the Museum works" carries the links to the Museum's texts. A line
of links follows each of "Take part", "Using the images"
and "Check it yourself", found by the heading's slug, and leaves out a link the
section's own words already give. A line with no link left is not shown.
Between the pull quote and the rule, a line names the statement, links to its
own page and gives its date when the record has one.
The statement needs a title, the rule, the section on custody above the rule
(under either heading) and "How the Museum works" below it, with no words
between the rule and the next heading. Otherwise, or
when the registry cannot be read or has not filed the statement under About,
the page shows that draft.

Under the section on custody, the page shows the signers of the Safe
that the Museum's records name, and how many must agree. The server reads them
from Ethereum at the latest block, through 6529's own RPC, `rpc1.6529.io`, and
the visitor's browser fetches its answer from
`/museum/network/about/signers.json`. For each signer the server reads the
primary ENS name, where there is one, and the identity on the 6529 Network through
`gateway.6529.io`: handle, display name and picture. A signer whose identity
cannot be read shows its ENS name and address only. When no identity can be
read, a line under the list says so. The server also looks back through the
128,000 blocks up to the block it read, about 18 days, in windows of 2,000
blocks. A line gives the date, block and transaction of the newest event that
set the signers or the threshold. When no such event falls in that span, or the
look-back fails, the line comes from the Museum's custody record. That record
is a PRV_OBSERVATION of kind `chain_state` with local ID
`6529NM-SAFE-SIGNERS-<yyyymmdd>`. Its `body.result.safe.address` names the
Safe, in any letter case, and `body.result.last_change` gives the block, time
and transaction. A reading without `body.result.safe.address` names the Safe by
the address in `body.target`, a CAIP-10 account. Each new reading gets a new local
ID. Of the readings not withdrawn or superseded, the one whose local ID carries
the latest date counts. A change after that reading stays unseen while the
look-back fails. One that falls before the look-back's span stays unseen until
a later reading records it. Meanwhile the line gives the reading's older
change. Without such a record, the line is left out.

Each server process keeps its last good answer in memory and runs one read at
a time. It starts a read only when a request comes and ten minutes have passed
since the last read started, whether that read succeeded or failed. A request
that comes while a read is running or due waits for it, so an answer from the
latest read is never served more than ten minutes after that read started. A
read fails only when the latest block, the signers or the threshold cannot be
read; ENS names, identities and the look-back do not make it fail. An answer
from the latest read is sent with `Cache-Control: public` and an `s-maxage` of
the seconds left until it is ten minutes old. Its `max-age` is at most 60
seconds within that, so CloudFront and the browser do not keep it longer
either. After a failed read the process serves its last good answer, marked
`"stale": true` and sent with `Cache-Control: no-store`, until a later read
succeeds. When no read in the process has succeeded, it answers 503 at once
while no read is running or due, and the box shows "The signers could not be
read from Ethereum." and **Try again**. The box shows the same when the
browser's fetch fails or takes more than 20 seconds, when the registry cannot be
read, and when the records name no single custody account on Ethereum mainnet.

"How the Museum works" gives one line each to the founding note, the policies,
the statements, the standards and the Questions page, each followed by its
links; the standards are listed on a page of their own. The About statement is
the page itself, so it is not linked there. A statement that names no
Questions line still gets the page's own line after its lines.

The Standards page lists its texts A to Z in three groups, each under its
heading. **Adopted standards** holds the texts whose
`ext.6529networkmuseum.document_class` is `adopted_standard`, **Written by the
Museum** those with `museum_standard` or no class the site knows, and
**Reports** those with `report`, under a line on what a report measures. A group
with no text is left out. While no text is an adopted standard or a report, the
page lists every text as one list with no headings.

**Questions** at `/museum/network/faq` answers common questions about the
Museum and 6529 Provenance in plain words, in six sections, and ends with the
registry's addresses, each linked to Etherscan or to an IPFS copy. A contents
list under the title links the sections and the addresses. Its words are
site copy in `i18n/messages/museumCatalogue.faq.en-US.json`, its facts are
those of release 1, and it reads nothing from the registry. It names GitHub only
in words, for the Correction issue, with no link. About links it under "How the
Museum works", and the footer links it as "Questions about the Museum", beside
the registry contract and "How 6529 Provenance works".

A page shows only what the records establish. A policy text gets a page only
when a decision of the Network adopts it. The Museum's founding note and statements are listed on About and its
standards and reports on the Standards page, each text with its own page, once
the registry files them there. A work's status is
**In the Collection**, **Coming** or **Proposed**; a decision's outcome is
**Adopted**, **Not adopted** or **Open**. A decision page gives what was
decided in the decision record's own words; a work with no published image
says so in the image's place. Every page
ends with **Record**, the registry record behind it: subject ID, version,
digest, content ID and transaction. The footer states how many records the page
was computed from and at which block.

When the record of a work or series names its Art Blocks project
(`platform_project`), one line shows it: on a work page as **Project** in
**Record**, and on a series page under the artists. The line gives the project
number and its contract, then the Curated Series or, without one, the Art
Blocks category, then the Art Blocks 500 mark when `art_blocks.ab500` is true.
The contract address is shortened on screen and given in full on hover and to
screen readers.

When the registry records a Network vote voter by voter (an `api_status`
observation `<decision>.TALLY-NN` about the decision), the decision page adds
**How the 6529 Network voted** after **Voting**. It opens on the date the Wave
decided and the TDH for and against, set larger, then the date the proposal was
posted and the number of voters. For an approval Wave it states the Wave's rule:
the threshold that the TDH for a proposal, less the TDH against it, must reach,
and how long it must stay at or above that threshold. When the list of votes and
the Wave's own total differ, it gives three
figures: the net of the listed votes, the Wave's own total and the difference. It
says that the Wave's own total is the final vote it recorded when it decided. It names the withdrawn votes and the
votes that counted 0 TDH, with how many there are. A table then lists the votes,
largest first, in fixed columns that fit a phone's width. Each row gives the
voter's 6529.io profile, the vote (for, against or withdrawn) and the TDH the
Wave counted, with the TDH cast under it where the two differ. The time of the
last vote in UTC has its own column, and moves under the voter's name on a
phone. The table shows 25 votes; the rest open in the same columns under **Show
N more votes**, which reads **Show fewer votes** while open. When voting was
still open at the read, the section says so and gives the date of the read once.
It gives where the proposal stood against the rule, and heads the figures TDH,
since nothing was counted yet. The decision's outcome, voter count and date
still come from its Wave status observation (`<decision>.API-01`).

Work, artist, organization, series, acquisition and decision pages carry
**In museum standards** directly above **Record**. It lists the authorities and
classifications the records give: an artist's Getty ULAN and Wikidata IDs, Getty
AAT terms with Getty's English labels (a work's object type, medium and
technique, an artist's role, a set's lot or series class; a term without a known
label shows its AAT number), and a work's date in words with its EDTF value.
Below, the subject's record in each standard: Linked Art (CIDOC CRM, JSON-LD)
for every subject, and for a work LIDO XML, plus a IIIF Presentation 3 manifest
and PREMIS when its records name image files. Each standard has a one-line
explanation and a summary; its full document opens in a disclosure, written in
the browser from the verified records, with **Copy** and **Download**. A work's
manifest is also served at `/museum/network/works/[workId]/manifest.json` (any
origin may read it), and **Open in a IIIF viewer** opens it in the Theseus
viewer. A part the records give nothing for is left out.

Some works are flashing animations, such as XCOPY's *MAX PAIN #4188/7394*.
When a work's presentation manifest says its still is the first frame of an
animated GIF, the work page labels the still "Still from the animation, frame 1
of 8", with the frame count from the manifest. The page offers the animation
only when three things hold. The manifest's display rules are the ones the page
follows, and its size limit has been confirmed by a flash review
(`max_css_width_status` is `confirmed_by_flash_review`). A digital object
documenting the work is the token's GIF, marked to play, with the manifest's
SHA-256. The record's warning then sits beside **Play flashing animation**.
**Play** fetches the GIF by its IPFS content ID and shows it only after its size
and SHA-256 match the record. It plays inside the work's frame, no larger than
the limit the manifest sets in CSS pixels on each side (`max_css_width_px`) or
the frame's width, and **Full screen** is hidden while it plays. **Stop the animation**, or Escape,
returns to the still. When the visitor's system asks for reduced motion, the
page shows the still alone, with a line saying the animation is not offered
while the device is set to reduce motion. Full screen, zoom, cards, the home slideshow, IIIF
manifests and social images show the still. A new limit in the manifest reaches
the page with the next registry release, without a deploy.

A work that runs live, such as a generator, shows the live work first, then
**Full screen** and the link to the page it runs from. When the work's
presentation manifest says how to use it (`live_view.instructions`), that text
follows on the next line, and screen readers read it as the frame's
description. A work whose manifest says nothing shows no such line. The still,
when recorded, stays below.

The home page opens with a slideshow of works in the Collection whose image is
a still of the work. A still of any shape is shown whole and centred in a fixed
3:2 frame, and the rest of the frame is black. The still's largest size must be
at least 1600 px wide and 1067 px tall. Works shown as video, as an HTML page or
running live are left out. The order of works is drawn for each visit, and the
show starts on the first. Each work comes from an acquisition drawn at random,
every acquisition with works left equally likely, and is then drawn at random
within it. The draw skips the acquisition of the last work drawn while another
has works left. The next work fades in after about eight seconds, once its image has
passed the same SHA-256 check as every Museum image; only the next image is
fetched ahead. The caption changes with the image. Three icon buttons,
**Previous**, **Pause** (**Play** while the show is stopped) and **Next**, sit
under the frame with **Full screen**. The show pauses while the pointer is over
it and stops when keyboard focus enters it. When the visitor's system asks for
reduced motion, the show starts stopped and the works change without the fade;
**Previous** and **Next** still move it, and **Play** starts it. In a browser
under automation, where `navigator.webdriver` is true, the show also starts
stopped, so its timer does not change the work until a browser check presses
**Play**. The frame and the caption keep one size, so nothing below them moves.

Under the slideshow, a tour follows one work in the Collection through seven
stations. They show its token on Ethereum, the 6529 Network's decision behind it,
who paid or gave, and the Museum's Safe that holds it, with the Safe's live
signers read as on the About page. Then come its record on the registry, the
sites that can open it, and how to take part. Each station has a headline, a
line and a **Proof** disclosure. It lists the transactions, records and links
behind the station. On the record's station, **Check the record** fetches the
record's bytes by their CID and checks them against the digest on chain, in the
browser. **Choose a way in** (Gift, Community purchase, Meme Card purchase, Open
call, Surprise me) switches to another work that came that way at any station.
A way is offered only when at least one work can travel every station: it is in
the Collection, has an image and a token, and an adopted decision of the Network
reaches its acquisition. Each visit carries up to six works a way, drawn as the
slideshow draws its works. The tour opens on another work than the slideshow's
first when there is one. On the doors station, **Switch off 6529.io** darkens the
6529.io door while the plain page, the raw record and the terminal keep showing
the work. A work shown as video or HTML appears only as its still. On a first
visit the tour plays by itself once half of it is in view. It waits four seconds
at the opening, then moves on every eight seconds. Any click, tap or key stops
it, and an icon button, **Pause** (**Play** while the tour is stopped), sits
beside the station counter. It never plays by itself under reduced motion or in
a browser under automation. **Previous** and **Next**, the numbered station
list, the arrow keys and a swipe move it. The stage keeps one height at every
station, so nothing below it moves.

The home page explains how the registry becomes the Museum; **Verify** checks
each record's contents against the digest stored on chain, in the visitor's
browser. When some records fail, Verify says how many and lists up to ten with
the reason for each.

The site reads records from the registry only while the contract at its
address runs the registry code the Museum names, declares the registry
interface and has the Museum's owner. When a read fails one of these checks,
the server reads once more. When the second read fails one too, the server
drops its last snapshot and the pages show the Museum as unavailable. Verify
reads the registry once, from the visitor's browser, and when the contract
fails one of these checks, Verify names the check and checks no record. No
record counts as verified unless the registry holds exactly one live
`PRV_REGISTRY` record, the registry declaration. That record must verify, have
kind and local ID `declaration`, and name this registry, its own namespace,
the profile version it is written in and subject derivation `v1`. Verify says
whether the declaration is missing, appears more than once or fails that
check. `lib/museum/onchain/constants.ts` alone sets the network, the registry
and its explorer. The footer gives the hash of the block the pages were drawn
from and links that block on the explorer. A reader can compare that hash with
the one the explorer or any other node gives for the block. When the registry
is frozen, the footer says so and links the successor when the registry names
one. Still images are checked against the file index of the latest sealed
release before they are shown. Images come only from that index and the
presentation manifests it lists. When a read cannot verify the index or a
manifest that the server's last snapshot verified, the server refuses the read.
It keeps serving that snapshot, and reads again after thirty seconds, for up to
an hour of counted refusal time. Each refused read adds the time since the one
before, and a quiet gap counts ten minutes at most. A run of refused reads ends
only when a read is served, or when the server drops its last snapshot after
the registry checks above fail. Past the hour, the server serves the new read,
and the works whose manifest did not verify, or every work when the index did
not, show no image. A read that fails only where the last snapshot failed too,
or only on a manifest that snapshot did not list, is served. A work's
**Record** says when its video or HTML work plays without that check, and marks
a release that is still open. An organization page lists the works its records
link, or else, under a heading that says so, the works whose copyright or
credit line names it.

Each card on **Acquisitions** gives at most one date, and the acquisition's
page gives the same one. For an acquisition in the Collection it is the day the
Museum received its works, the day of the lot's last custody receipt:
"Received 19 October 2026" on the card, **Received** on the page. For one not
yet held it is the day it was decided: "Decided 9 July 2026" on the card,
**Decided** on the page. The date comes from `collection_entry` in the curated acquisition's
Museum profile. Until a record carries it, the steps give it: the last
receipt, or the first vote, acceptance or selection, in that order. An
acquisition with neither date, such as a lot in the Collection with no recorded
receipt, shows the day it was accessioned, else the day of its latest step.
That date is bare on the card and labelled on the page with the step's name,
such as **Accessioned** or **Paid**. An acquisition with neither date and no
dated step, such as one known only from a vote still open, shows no date. The
cards are listed newest first by the date they show, and cards with no date
come last.

An acquisition page tells how its works came to the Museum under **How it
came to the Museum** (`#how-it-came`), when its records keep that story: a
`gift-and-acquisition.md`, `community-funded-acquisition.md` or
`acquisition-narrative.md` text. The records file a story as a text about the
acquisition, as a report or as a text with a page of its own; a story with a
page of its own keeps that page. The section shows the story without its own title, with its notes, and
**Record** gives its proof under the section's name. A link in a text to the
file of a story with no page of its own goes to the section. Each work page in
the acquisition links the section under **Acquisition**, below the
acquisition's own link.

**Essays** has three sections, linked from under the page title. **Essays on
the Collection** lists essays on works in the Collection or coming to it. An
essay kept on an acquisition or series page links to its place there. Its
entry names the page it is part of when the essay's title does not already
name that page, apart from "a", "an", "the" and "of". A story of how works came to the Museum
is not an essay, so the page leaves it out, whatever section its record
names. **Guides** holds the rights guides and
_The Collection in Museum Standards_. **Research** comes last: _A field of
practice_ and the other research texts, today _Adjacent practice_, then a
closed disclosure, "Show the 27 studies", that holds only the studies of other
institutions, titled "Study: <institution>". A text's section is the one its
record names (`essay_section`). Without one, the path decides. The
Collection's essay paths go to **Essays on the Collection**, the rights guides
to **Guides**, and other texts under `institutional-practice/` to
**Research**; every other text goes to **Guides**. A text kept on an
acquisition or series page is listed only when it belongs to **Essays on the
Collection**. Each entry shows the record's one-line summary, or else the first
sentence of the text's first prose paragraph, cut at 200 characters. No entry
shows a date.

The Museum's sitemap is `/museum/network/sitemap.xml`, built from the registry
at request time; the site-wide sitemap leaves the Museum out and `robots.txt`
points to it.

## Features

- [A field of practice](feature-institutional-practice.md): the comparative
  study of museums and digital-art organizations, now an essay.
- [Retired Museum addresses](#retired-addresses): what happens to the
  addresses of the earlier GitHub-backed Museum and the on-chain preview.

## Flows

- From the home page, every work, artist, acquisition, decision and essay is
  reachable in two clicks: through the menu to an index, then to the item.
- A work page links to its artist, series, acquisition and decision. When
  the acquisition's page tells how the works came, the work page links that
  section too. An acquisition page links back to its works and the decisions
  that authorized it.

## Troubleshooting

- When the registry cannot be read, Museum pages say so and offer
  **Try again**; nothing from an older source is shown in its place.
- An address the registry does not contain, such as an unknown work or artist,
  shows the Museum not-found page and answers with HTTP status 404.
- An address of the retired Museum that the new Museum does not use also
  answers 404 (see below).

## Retired addresses

The GitHub-backed Museum and the `/museum/network-onchain` preview were retired
on 29 November 2026. Their addresses are not redirected: an address the new
Museum does not use, such as `/museum/network-onchain/**`,
`/museum/network/projects/**`, `/objects/**`, `/accessions/**`, `/gifts/**`,
`/programs/**`, `/acquisition-programs/**`, `/collections/**`,
`/governance/**`, `/about/governance/**`, `/research/**`, `/stories/**`,
`/methodology/**`, `/rights/**`, `/organizations` or `/works`, shows the normal
not-found page with HTTP status 404. Addresses the new Museum kept, such as
`/museum/network`, `/collection`, `/artists`, `/about` and `/search`, work as
before. Use the menu or **Search** to find an item's new page.

## Stubs

There are no Museum documentation stubs in this area.

## Related Areas

- [Navigation](../navigation/README.md)
- [Documentation home](../README.md)
