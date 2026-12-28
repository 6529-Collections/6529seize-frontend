# Wave cards on `/discover`

Open `Discovery` and select `Worth Checking Out` to browse up to 20 Waves.
The [home page](../../home/feature-home-discovery-grids.md) shows up to six
under `Tired of bot replies?`.

Select a card or row to open the Wave at `/waves/{waveId}`. If you see a
locked preview, connect your wallet. Check the
[Wave’s participation rules](../flow-wave-participation.md) before posting
or voting. Direct messages open from
[the conversation list](../sidebars/feature-wave-list-navigation.md) at
`/messages/{waveId}`.

## On screens narrower than 640px

While the list loads, placeholders reserve space for one large card and the rows
below it. Use the sliders beside the tabs to change the sort order or set a
score threshold.

- The first card shows a large cover, up to two lines of description and an
  `Open wave` button.
- When `The Memes - Main Stage` comes first, its card reserves space for the
  latest winning artwork. The Wave emblem appears in the corner. Tap the
  information icon to see the artwork, title and artist. At the next scheduled
  decision, the card shows the original Wave cover until the app receives
  the new result. The cover also appears if the image is missing or fails to load.
- Each row below the card shows a thumbnail and up to one line of description.
  A green time means someone posted a drop in that Wave less than 10 minutes
  ago. The drop count stays gray.

## On screens 640px wide or wider

The width of the results area determines how many cards fit in a row.
With the default text size, you see one card below 620px, two from 620px
through 939px and three from 940px. Opening a side panel can reduce the
space for cards. Loading placeholders follow the same layout.

Use the sort and score controls above the grid. If some controls are offscreen, scroll
the row or use the arrows at its edges.

When `The Memes - Main Stage` comes first, the grid uses winning artwork
the app has already loaded. If you refresh the same tab, the grid can reuse
the last public preview for up to 15 minutes or until the next scheduled
decision, whichever comes first. Otherwise, the card shows the original
Wave cover. Select the information icon on the artwork to see its title and
artist.

Each card shows the latest activity and drop count below the Wave name.
A green dot and time mark a drop posted less than 10 minutes ago.
The card reserves two lines for the description. A dark tint behind the text
keeps it readable. The browser samples the tint from the cover, saves it for
that image and uses dark gray if it cannot sample the color. On desktop,
hovering lifts the card and zooms the image unless you prefer reduced motion.

## How to read the scores

Below 640px, tap `Scores` beside the heading to show or hide scores for all
results. Grid cards show the available scores below the description.

- `Score` combines Wave quality and recent activity into a visibility score
  out of 100. Quality limits how much activity can raise the score.
- `Hot` measures recent posting activity out of 100. Posts from higher-level
  profiles carry more weight.
- `REP` shows the Wave’s full signed REP total. If the total is missing, the
  card shows the REP score out of 100. For example, a screen reader announces
  `Wave REP positive 500` for a total of +500 and
  `Wave REP score 72 out of 100` for a score of 72.

Select `Score formula` beside the tabs or the calculator beside the heading
on a phone to see how the app calculates the scores.

## What appears in a preview

The preview comes from the Wave description drop. It can contain text, media
or both. The card hides Markdown formatting and preserves thumbnails.
If the description contains only a 6529 drop link or a GIPHY GIF link, the
grid can show the drop number or GIF source in place of the long URL.
Other plain URLs keep their original text, including any `_` characters.
Select anywhere in the preview, including a URL, to open the Wave.
You can also open a Wave with an empty description.

Headings, controls, loading announcements and empty results use the selected
language where available. Missing translations use US English. Wave names
and descriptions keep their original language.

## If you cannot find a Wave

- If the list is empty, check the sort order and score threshold. Select
  `All` to clear an active threshold.
- If the list fails to load, select `Try again` or refresh `/discover`.
- If a Wave fails to open, find it in `/waves`. For a conversation, try
  `/messages`. For a locked or missing thread, see
  [Wave troubleshooting](../troubleshooting-wave-navigation-and-posting.md).
