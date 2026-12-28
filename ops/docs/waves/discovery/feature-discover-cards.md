# Wave cards on `/discover`

Open `Discovery` and select `Worth Checking Out` to browse up to 20 Waves.
The [home page](../../home/feature-home-discovery-grids.md) shows up to six
under `Tired of bot replies?`.

Select a card or row to open the Wave at `/waves/{waveId}`. Direct message
cards elsewhere open `/messages/{waveId}`. The usual sign-in and Wave access
rules apply.

## On screens narrower than 640px

While the list loads, placeholders reserve space for one large card and the rows
below it. Use the sliders beside the tabs to change the sort order or set a
score threshold.

- The first card shows a large cover, up to two lines of description and an
  `Open wave` button.
- When `The Memes - Main Stage` comes first, its card reserves space for the
  latest winning artwork. The Wave emblem appears in the corner. Tap the
  information icon to see the artwork, title and artist. If no image is
  available or it fails to load, the card shows the original Wave cover.
- Each row below the card shows a thumbnail and up to one line of description.
  A green time means someone posted a drop in that Wave less than 10 minutes
  ago. The drop count stays gray.

## On screens 640px wide or wider

The grid fits one, two or three cards per row, depending on how much space
is available. The loading placeholders follow the same layout. Use the sort
and score controls above the grid. If some controls are offscreen, scroll
the row or use the arrows at its edges.

When `The Memes - Main Stage` comes first, its card shows the original Wave
cover unless the app already has the winning artwork. Select the information
icon on the artwork to see its title and artist.

Each card shows the latest activity and drop count below the Wave name.
A green dot and time mark a drop posted less than 10 minutes ago.
The card reserves two lines for the description. A dark tint behind the text
keeps it readable. The browser samples the tint from the cover, saves it for
that image and uses dark gray if it cannot sample the color. On desktop,
hovering lifts the card and zooms the image unless you prefer reduced motion.

## How to read the scores

Below 640px, tap `Scores` beside the heading to show or hide scores for all
results. Grid cards show the available scores below the description.

- `Score` measures visibility out of 100.
- `Hot` measures hotness out of 100.
- `REP` shows the Wave’s full signed REP total. When the total is missing,
  the card shows the REP score out of 100. Screen readers distinguish the
  total from the score.

## What appears in a preview

The preview comes from the Wave description drop. It can contain text, media
or both. The card hides Markdown formatting and preserves thumbnails.
If the description contains only a 6529 drop link or a GIPHY GIF link, the
grid can show the drop number or GIF source in place of the long URL.
Other plain URLs keep their original text, including any `_` characters.
Select anywhere in the preview, including a URL, to open the Wave. If the description has no text or media,
you can still open the Wave.

Headings, controls, loading announcements and empty results use the selected
language where available. Missing translations use US English. Wave names
and descriptions keep their original language.

## If you cannot find a Wave

- If the list is empty, check the sort order and score threshold. Select
  `All` to clear an active threshold.
- If the list fails to load, select `Try again` or refresh `/discover`.
- If a Wave fails to open, find it in `/waves`. For a conversation, try
  `/messages`.

## Related pages

- [Wave Discovery Index](README.md)
- [Waves Index](../README.md)
- [Wave Participation Flow](../flow-wave-participation.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Wave Create Modal Entry Points](../create/feature-modal-entry-points.md)
- [Sidebar Navigation](../../navigation/feature-sidebar-navigation.md)
