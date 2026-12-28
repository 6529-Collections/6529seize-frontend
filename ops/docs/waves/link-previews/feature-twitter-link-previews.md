# Twitter/X link previews in wave drops

Open a drop with a Twitter/X post link to read the post and view its media
in the drop. Each supported link gets its own [preview card](README.md).
Select the card to open the original post on X.

## Where cards appear

- In waves (`/waves/{waveId}`) and direct messages (`/messages/{waveId}`), use
  the actions beside the card to open or copy the link.
- Wave leaderboards that show drop text and boosted cards on the homepage
  (`/`) use the same preview without the side actions. A boosted card shows
  the post when the drop's selected preview link points to it.

If you [hide previews](feature-link-preview-toggle.md) on your drop, the
links stay plain. To show them again, open your drop in the thread on desktop
and select `More` > `Restore link previews`.

## Playing a GIF

A GIF loops silently while its card is in view. Scroll past the card to pause
it. Select `Pause animation` in the lower left to keep it paused when you
scroll back. Select `Play animation` to resume.

If you prefer reduced motion or your browser blocks autoplay, select
`Play animation` to start the GIF. With a keyboard, press Tab to move from
the media link to the button, then press Enter or Space.

If the GIF fails to load, the card shows its still image. If the image also
fails, select `Media on X` to open the post.

## Which links work

The link must point to `twitter.com`, `x.com` or a subdomain such as
`mobile.twitter.com`. It must include `status/{numericId}` or
`statuses/{numericId}`. These forms also work.

- `https://x.com/i/web/status/{numericId}`
- `https://twitter.com/#!/user/status/{numericId}`
- Post links with query parameters after the ID

A Twitter/X link with a missing or nonnumeric post ID stays a regular link.

## What loads in the card

A placeholder appears while 6529 requests the post from X. The card shows the
author, text, media, timestamp and counts that X supplies. The counts are
read-only and reflect the preview at the time it loaded. The card formats
counts and timestamps for your language. When X sends a date as text, the
card shows it as written.

If X identifies the post as an X Article, the card shows the title, excerpt,
cover image and article link below the author's commentary. A `t.co` link
alone does not make a post an article.

The preview can still show text when X omits the media. If X supplies a GIF
thumbnail, 6529 can try to play the matching video. When you
[jump to a drop or load earlier messages](../chat/feature-scroll-behavior.md),
the card can reuse the same preview for up to ten minutes.

If 6529 cannot load the post, use `Open on X` or copy the original URL.
If the card itself cannot appear in the drop, the link stays available.

## Other previews

- [External links](feature-external-link-previews.md)
- [YouTube videos](feature-youtube-link-previews.md)
- [Other social platforms](feature-social-platform-previews.md)
