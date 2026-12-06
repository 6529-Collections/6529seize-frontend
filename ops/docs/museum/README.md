# Network Museum

## Overview

The 6529 Network Museum at `/museum/network` collects art chosen by the 6529
Network. Every Museum page is computed from the verified records of the
6529 Provenance registry, an on-chain record of the Museum's works, artists,
acquisitions, decisions and texts. Today the registry is a test deployment on
the Sepolia test network. The site reads it at request time and keeps what it
read for up to ten minutes, so a new registry release appears without a deploy.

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
| Search                               | `/museum/network/search`               |

A page shows only what the records establish. A policy text gets a page only
when a decision of the Network adopts it. The Museum's founding note,
statements and standards are listed on About, each with its own page, once
the registry files them there. A work's status is
**In the Collection**, **Coming** or **Proposed**; a decision's outcome is
**Adopted**, **Not adopted** or **Open**. A decision page gives what was
decided in the decision record's own words; a work with no published image
says so in the image's place. Every page
ends with **Record**, the registry record behind it: subject ID, version,
digest, content ID and transaction. The footer states how many records the page
was computed from and at which block.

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

The home page explains how the registry becomes the Museum; **Verify** checks
each record's contents against the digest stored on chain, in the visitor's
browser.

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
- A work page links to its artist, series, acquisition and decision; an
  acquisition page links back to its works and the decisions that authorized
  it.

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
