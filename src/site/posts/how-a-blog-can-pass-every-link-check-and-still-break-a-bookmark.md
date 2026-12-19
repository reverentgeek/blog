---
id: e41f5880fbe811f187527fd822177c52
title: "How a Blog Can Pass Every Link Check and Still Break a Bookmark"
feature_image: /content/images/how-a-blog-can-pass-every-link-check-and-still-break-a-bookmark/how-a-blog-can-pass-every-link-check-and-still-break-a-bookmark.png
feature_image_alt: "SiteSquatch reports 222 links checked and zero broken. So why did the bookmark break?"
description: "Rename a file, and every link on your blog can follow it. What happens to the link in last week's email? Let's find out with SiteSquatch."
meta_description: "Compare two builds of your site with ssqch diff, spot a broken bookmark and a changed Atom feed ID, and keep the original URL with a permalink."
date: 2026-12-19
slug: how-a-blog-can-pass-every-link-check-and-still-break-a-bookmark
featured: true
render: md
tags:
  - web-development
  - nodejs
  - projects
---

Suppose you’re the author of a blog post called *I Know What I Saw*. Someone has sent you a better photograph. You’d like to add the word *Probably*.

One word. How much trouble could that be?

The post is in the starter blog that comes with [SiteSquatch](https://sitesquatch.dev/), a website builder I’ve been working on. Its title lives in a Markdown file. Change the title and build the blog again. The home page, the post, the list of sightings, and the feed all pick up the correction. So do the Markdown copies. Nine files change. The address stays put.

Now tidy up the filename to match. Change `i-know-what-i-saw.md` to `i-know-what-i-probably-saw.md`.

The next build has some encouraging news.

```text
Links   222 checked, 0 broken
```

Here’s the link I’d like you to check. It’s the one somebody pasted into an email last week.

<figure>
<video controls playsinline preload="none" width="432" height="540" style="max-width:100%;height:auto;margin:auto" poster="/static/field-report-01.png" src="/static/field-report-01.mp4" aria-label="The missing bookmark, a silent walkthrough of the three edits described in this post"></video>
<figcaption><a href="https://reverentgeek.com/static/field-report-01.mp4">Watch The Missing Bookmark</a> (45 seconds, no audio).</figcaption>
</figure>

## Where did the post go?

The starter uses the filename to make the address. Every page on the blog that links to this post gets the new address. Last week’s email is a little harder to rebuild.

Save the original build in a folder called `before` and the one with the renamed file in a separate folder called `after`. Use fresh folders so you don’t pick up leftovers from an earlier build. With Node.js 24 or newer, go to their parent folder and run this command.

```sh
npx ssqch diff before after
```

You can do this with two folders of HTML from the generator you already use. For this post, the comparison shows the old page disappearing and a new one turning up. In the SiteSquatch 0.23.0 starter, the post moved from `/posts/i-know-what-i-saw/` to `/posts/i-know-what-i-probably-saw/`.

There’s a second change that’s easy to miss in a browser. The starter uses the post’s URL for its Atom feed ID. The old entry dropped out of the feed. To a feed reader, the correction can look like a brand-new sighting.

## Keep the name and the address

Keep the new filename. Put this line in the post’s front matter, just below the first `---`.

```yaml
permalink: /posts/i-know-what-i-saw/
```

Now build again. The bookmark works. The feed entry has its original ID. Compare this build with the one where only the title changed and all 46 files match, byte for byte.

That’s the part I want to see when a coding agent finishes an edit. Show me the old address, what’s there now, and what else changed. It’s a good question to ask when I made the edit, too.

[Try all three edits in your browser](https://sitesquatch.dev/field-reports/the-missing-bookmark/). There’s a prompt for your coding agent and a walkthrough if you’d like to do the experiment yourself.
