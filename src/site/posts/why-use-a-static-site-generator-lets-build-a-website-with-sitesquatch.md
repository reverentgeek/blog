---
id: 43d66950fbba11f1831157d863add23d
title: "Why Use a Static Site Generator? Let's Build a Website with SiteSquatch"
feature_image: /content/images/why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch/why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch.png
feature_image_alt: "SiteSquatch pulls the starter cord on a red generator that spits out web pages."
description: "How often does the punchline to a dad joke change? Let's build an interactive website with SiteSquatch and see what that has to do with static site generators!"
meta_description: "Build an interactive dad joke site with SiteSquatch, learn how a CDN delivers static files, and see when to use browser storage or MongoDB."
date: 2026-12-19
slug: why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch
featured: true
render: md
tags:
  - web-development
  - nodejs
  - javascript
  - projects
  - databases
---

On January 1, 2021, I challenged myself to draw a dad joke every day for a month. I got a little carried away and ended up [drawing 365 dad jokes](/the-illustrated-book-of-dad-jokes/)!

Along the way, folks suggested I turn the illustrations into a book, a daily calendar, a website where you could get your daily dose of dad jokes, and even a dad joke API.

I [published the book](/dad-jokes/). Let's build the website!

I'm calling it *The Daily Groan*. We'll use [SiteSquatch](https://sitesquatch.dev/) (`ssqch` on the command line) to build the site and a little JavaScript to serve up a different joke every day without rebuilding a single page.

Let's say we'd like folks to be able to browse all the jokes, share a link to a particular joke, save their favorites, and, of course, get a different joke every day. How would you go about building that website? What would you use for a database?

Here's one more question. How often does the punchline to a dad joke change?

**In this post**

* [What's a static site generator, and why use one?](#what-is-a-static-site-generator)
* [Why SiteSquatch?](#why-sitesquatch)
* [Build The Daily Groan](#lets-build-the-daily-groan)
* [Handle a spike in traffic with a CDN](#how-does-a-cdn-make-a-website-faster)
* [Decide when you need a database](#when-would-i-use-a-database)
* [Explore other sites you can build](#what-else-can-you-build-with-sitesquatch)

## What is a static site generator?

A **static site generator** (SSG) is a tool that combines your content and templates to create HTML files ahead of time. When someone asks for a page, all the web server has to do is send them the file.

Back in the late '90s, I built an intranet application for DuPont using classic ASP and SQL Server. Folks at different manufacturing sites could log in and update documents, training materials, and safety information for their employees. I didn't realize it at the time, but I'd built a content management system (CMS).

In 2000, I jumped on the dot-com bandwagon. Guess what I built at my next job? Another CMS. When .NET came along, what was the first thing I built? 😁

So, if you'd asked me how to build a dad joke website, there's a pretty good chance I would have started with a database. When you request a joke, the application looks up the joke, plugs the question and answer into an HTML template, and sends the resulting HTML back to your browser.

If you and I both ask for the same joke, we're going to get the same HTML. For that matter, I can tell you right now what the HTML for all 365 jokes will look like.

So, why don't we go ahead and generate all those pages? We can run one command and copy the resulting files to pretty much any web server.

"But, David, didn't you say you wanted a *different* joke every day?"

Yep! And I'd like you to be able to pick your favorite jokes without having to call me so I can rebuild the website.

## Can a static website be dynamic?

Absolutely! In my talk, [JAMstack Web Apps at Ludicrous Speed](https://speakerdeck.com/reverentgeek/jamstack-web-apps-at-ludicrous-speed), I like to compare a static website to a native mobile app.

Think about the weather app on your phone. Somebody built that app before you downloaded it. It came with most of what it needs to display a forecast. Now, did they know what the weather was going to be at your house next Tuesday when they built the app?

I certainly hope you don't have to go to the app store and download a new version every time it rains!

The app can ask an API for the latest forecast and update the display. You can do exactly the same thing in a browser. **A static website can be as dynamic and interactive as you want it to be.**

## Why use a static site generator?

Years ago, I [moved this blog from Ghost to Eleventy](/moving-from-ghost-to-eleventy/). I liked Ghost. However, I was perfectly happy writing my blog posts in Markdown using Visual Studio Code and checking them into Git.

So, why keep paying to run Ghost, WordPress, or any other CMS just to crank out the same HTML over and over again? If we're all going to see the same page, why not build it once and serve it up to everybody?

Today, when I push a change to the `main` branch of [my blog's GitHub repository](https://github.com/reverentgeek/blog), Netlify builds and deploys the site. By the time you get here, the HTML for this post, the link to it on the home page, and the entry in my [Atom feed](/feed.xml) are all sitting in files. I don't have to keep a Node.js application and a database up and running for you to read my blog.

Of course, there's a tradeoff. If I find a typo in this post (what are the odds?), I have to fix it, build the site again, and deploy it. In my case, once I push the fix to GitHub, the rest happens automatically.

## Why SiteSquatch?

Well, for one thing, [I built it](/what-i-learned-building-a-static-site-generator-in-rust/). 😁 It's also what I use to build this blog.

A while back, I wrote [a plugin for Eleventy](/edgejs-template-plugin-for-11ty/) so I could use Edge.js for my templates. With SiteSquatch, Edge.js is built in. I can write my blog posts in Markdown, put all my dad jokes in a JSON file, and use the same template language for both sites.

With [pagination](https://sitesquatch.dev/docs/templates/), SiteSquatch can turn each item in that JSON file into a web page. How many templates do you suppose we'll need to build a home page and 365 individual joke pages?

Two!

SiteSquatch can also compare two builds and show you which pages were added, changed, or removed. We'll try that at the end of this post.

You can [browse the SiteSquatch source on GitHub](https://github.com/reverentgeek/sitesquatch) or [dig into the documentation](https://sitesquatch.dev/docs/). Let's see how this works.

## Let's build The Daily Groan

You'll need [Node.js](https://nodejs.org/) 24 or higher and your favorite text editor.

If you'd like to skip ahead, [download the completed project](/static/the-daily-groan.zip). I threw in a little CSS, a SiteSquatch illustration, and four more jokes. Unzip the file, open a terminal in the `dad-jokes` folder, and run `npm ci` followed by `npm run dev`. Open the URL SiteSquatch displays. If port 8080 is busy, use `npm run dev -- --port 0`.

If you'd like to follow along, we'll start with an empty folder.

## Step 1: Set up SiteSquatch

From a terminal, run the following commands to create a project and install SiteSquatch.

```sh
mkdir dad-jokes
cd dad-jokes
npm init -y
npm install --save-dev ssqch@0.23.1
```

SiteSquatch has [starters for blogs and documentation sites](https://sitesquatch.dev/docs/field-guide/). Surprisingly, there's no starter for dad jokes. We'll build this one from scratch.

Create a file named `ssqch.config.mjs` in the `dad-jokes` folder.

```js
import { defineConfig } from "ssqch";

export default defineConfig({
  dirs: { input: "src", output: "dist" },
  templateFormats: ["edge"]
});
```

We're telling SiteSquatch to look for our templates in the `src` folder, put the finished website in the `dist` folder, and use [Edge.js](/edgejs-template-plugin-for-11ty/) to render our templates. I'm a big fan of Edge.js. If you're more comfortable with Jinja, Nunjucks, Liquid, Handlebars, or EJS, SiteSquatch supports those, too.

## Step 2: Create our highly sophisticated dad joke database

Create a folder named `src` and, under that, a folder named `_data`. Create a file named `src/_data/jokes.json` and add the following JSON.

```json
[
  {
    "slug": "cheese",
    "question": "What do you call cheese that isn't yours?",
    "answer": "Nacho cheese!"
  },
  {
    "slug": "scarecrow",
    "question": "Why did the scarecrow win an award?",
    "answer": "He was outstanding in his field!"
  }
]
```

SiteSquatch makes the contents of `jokes.json` available to our templates as a JavaScript array named `jokes`. We'll use the `slug` to give each joke a unique URL so you can send a link to your friends and family.

You're welcome.

## Step 3: Build the home page

Create a file named `src/index.edge`.

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>The Daily Groan</title>
</head>
<body>
  <h1>The Daily Groan</h1>
  <ul>
    @each(joke in jokes)
      <li>
        <a href="/jokes/{{ joke.slug }}/">{{ joke.question }}</a>
      </li>
    @end
  </ul>
</body>
</html>
```

The `@each` directive loops through our array of jokes. For each joke, we create a link using the slug and the question. Let's see what that looks like! From the `dad-jokes` folder, run the following command.

```sh
npx ssqch serve --port 0
```

The `--port 0` option lets SiteSquatch pick an available port. Open the URL it prints in your browser. You should see both questions. If you click on either one, you'll quickly discover we're missing something fairly important.

## Step 4: Generate a page for every joke

We could create a file for each joke. As someone who's drawn 365 of these things, I'd like to suggest an alternative.

Create a file named `src/joke.edge`.

```html
---
pagination:
  data: jokes
  size: 1
  alias: joke
permalink: "/jokes/{{ joke.slug }}/"
---
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{{ joke.question }}</title>
</head>
<body>
  <p><a href="/">The Daily Groan</a></p>
  <main>
    <h1>{{ joke.question }}</h1>
    <details>
      <summary>I give up!</summary>
      <p>{{ joke.answer }}</p>
    </details>
  </main>
  <p><a href="/">More dad jokes</a></p>
</body>
</html>
```

The stuff between the two sets of three dashes at the top of the file is called **front matter**. This is where we tell SiteSquatch how to turn one template into a whole bunch of pages.

You may be familiar with **pagination** if you've ever displayed, say, 10 products at a time on a page. What happens if we [set the page size to one](https://sitesquatch.dev/docs/templates/)? We get a page for every item in the array!

`data` tells SiteSquatch which array to use, and `alias` gives us a name for the current item. We can even use `joke.slug` in the `permalink` to tell SiteSquatch where to put the page.

Go back to the home page and click on the question about the scarecrow. Click **I give up!** to reveal the punchline. How cool is that? The browser does all the work of hiding and showing the answer for us with the HTML `<details>` and `<summary>` elements.

## Step 5: What about the joke of the day?

If I've already got you on the home page, why make you go to another page to get today's punchline? Let's put the answer right there with the question.

In `src/index.edge`, add the following immediately after the link inside the `<li>` element.

```html
<details hidden>
  <summary>
    <strong>Joke of the day</strong>
    <span>{{ joke.question }}</span>
    <span class="action">Show punchline</span>
  </summary>
  <p>{{ joke.answer }}</p>
</details>
```

Let's make it obvious where to click. Add the following to the `<head>` of `src/index.edge`.

```html
<style>
  summary { cursor: pointer; }
  summary span { display: block; margin-top: .5rem; }
  .action {
    width: fit-content;
    padding: .6rem 1rem;
    border-radius: 2rem;
    background: darkgreen;
    color: white;
  }
</style>
```

For now, all those `<details>` elements are hidden. Let's pick one to show. Add this script just before the closing `</body>` tag.

```html
<script>
  const list = document.querySelector("ul");
  const day = Math.floor(Date.now() / 86400000);
  const today = list.children[day % list.children.length];
  const details = today.querySelector("details");
  const link = today.querySelector("a");
  link.textContent = "Link to this joke";
  details.append(link);
  details.hidden = false;
  details.addEventListener("toggle", () => {
    details.querySelector(".action").textContent =
      details.open ? "Hide punchline" : "Show punchline";
  });
  list.prepend(today);
</script>
```

There are 86,400,000 milliseconds in a day. Divide the number of milliseconds since January 1, 1970, by that number and round down, and we know how many whole days have passed. We divide that number by the number of jokes and use the remainder (`%`) to pick one. With two jokes, we'll alternate between zero and one. We move the link inside the selected joke so you can still share it, show the question, and move the whole thing to the top of the list.

Refresh the home page. Click **Show punchline** under the joke of the day. There's your answer! The question and the label are both inside `<summary>`, so clicking either one works. The `toggle` event lets us change the label to **Hide punchline**.

Add one to `day` inside the brackets (`list.children[(day + 1) % list.children.length]`) to get a sneak preview of tomorrow's joke. Then change it back.

Think about what we just did. You and I can download the exact same HTML on two different days and get two different jokes of the day! The browser figures out which one to feature when you load the page, and the day rolls over at midnight UTC.

We could go an entire year without having to rebuild the site. Granted, with only two jokes, by Wednesday you're going to start getting complaints.

## Step 6: Save your favorites

Of the two jokes, which one do you like better? Let's give you a way to remember that incredibly important decision.

In `src/index.edge`, add a button after the closing `</details>` tag, still inside the `<li>` element.

```html
<button hidden data-slug="{{ joke.slug }}"
  aria-label="Favorite: {{ joke.question }}">Favorite</button>
```

Add the following just below the first script. We'll use [`localStorage`](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage) to save your favorites in your browser.

```html
<script>
  for (const button of document.querySelectorAll("[data-slug]")) {
    const key = "favorite:" + button.dataset.slug;
    button.setAttribute("aria-pressed", localStorage.getItem(key) === "yes");
    button.hidden = false;

    button.addEventListener("click", () => {
      const save = button.getAttribute("aria-pressed") !== "true";
      if (save) {
        localStorage.setItem(key, "yes");
      } else {
        localStorage.removeItem(key);
      }
      button.setAttribute("aria-pressed", save);
    });
  }
</script>
```

SiteSquatch puts the slug in the HTML when it builds the site. JavaScript in your browser reads it using `button.dataset.slug`. That gives each joke its own key, such as `favorite:cheese`. Imagine what would happen if we saved the *position* of your favorite joke in the list and then rearranged the list every day!

The `aria-pressed` attribute tells folks using a screen reader whether the button is toggled on or off. We can use that same attribute to change the color of the button. Add this to the `<head>` of `src/index.edge`.

```html
<style>
  button[aria-pressed="true"] {
    background: darkgreen;
    color: white;
  }
</style>
```

Click **Favorite** next to one of the jokes and refresh the page. Still green? Cool! Now, copy the URL and open it in a different browser on the same computer.

Where'd your favorite go? Both browsers got the exact same HTML. Only one of them knows about your questionable taste in humor.

Want to see something fun? Open your browser's developer tools, select the Network tab, and click **Favorite** a few times. How many requests did we make to the server to save your changes? Zero!

## Step 7: Build the website for publishing

Stop the development server with `Ctrl+C` and run the following command.

```sh
npx ssqch build
```

Take a look in the `dist` folder.

```text
dist/
  index.html
  jokes/
    cheese/
      index.html
    scarecrow/
      index.html
```

Open `dist/jokes/scarecrow/index.html` in your editor. There's the question and the answer, right there in the HTML. You can [publish the contents of `dist`](https://sitesquatch.dev/docs/deploying/) and leave Node.js, SiteSquatch, and our highly sophisticated database on your development machine.

## What does the weather have to do with static websites?

Around 2011, I joined a startup that made it possible for folks to share photos and videos with their local media outlets. A lot of that content had to do with the weather. Snow, floods, tornadoes, you name it.

Our servers were in a data center roughly in the middle of the United States so our customers on the East Coast and the West Coast could have equally terrible experiences. 😁

When a big storm came through one of our customers' communities, we'd be up all day and night doing everything we could to keep the site up and responsive, including adding servers.

![A tornado equals a server meltdown.](/content/images/why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch/server-meltdown.png)

I wrote a blog post back in 2011 about [using RabbitMQ to help us process all those images and videos](/scale-windows-services-with-rabbitmq/). But the vast majority of our traffic came from folks *browsing and searching* the galleries.

If I could go back and build that application all over again, here's one thing I'd do differently.

Let's say you upload a picture of the snow in your backyard. Once we've processed and published your picture, I'd use a static site generator to build a new snapshot of the gallery that includes your picture.

![An uploaded photo goes through a build process that produces a static gallery page.](/content/images/why-use-a-static-site-generator-lets-build-a-website-with-sitesquatch/gallery-build.png)

Now, if 10,000 people want to see how much snow you got, how many more times do I need to query the database and build that gallery page?

## How does a CDN make a website faster?

I'd publish the gallery pages, images, CSS, and JavaScript to a **content delivery network** (CDN). A CDN has servers in lots of locations around the world. When you request a file, the CDN routes your request to a server close to you on the network. If it has a fresh copy, it can send it to you right away. Otherwise, it can fetch the file from another cache or the original server (the *origin*) and keep a copy for the next request.

Folks on both coasts get a shorter trip, and the CDN can handle a spike in requests for the same files without passing every one of those requests along to our servers.

I'd still use APIs for uploading photos and searching the galleries. But why should a bunch of folks looking at pictures of snow keep you from uploading yours?

[Netlify](https://docs.netlify.com/build/caching/caching-overview/) and [Cloudflare Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/) both include a CDN. You can also put [Amazon CloudFront](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html) in front of an Amazon S3 bucket or an existing web server.

"But, David, what happens when you fix that typo?"

That's one reason to pay attention to your cache settings. If you cache the HTML for a year, folks could be enjoying that typo for a long time! You can give HTML a short lifetime or have the CDN clear its cached copy when you deploy.

Other files can stick around a lot longer. On this blog, I use SiteSquatch to put a hash of the contents of my CSS file in its name. That lets me tell browsers and CDNs to keep the file for a year. Change the CSS and SiteSquatch generates a new filename and updates the links in the HTML. As soon as you get the updated HTML, your browser asks for the new CSS.

## When would I use a database?

I'd reach for a database when I need to share data across devices or between people. Then I'd ask another question. Can folks wait until the next build to see the changes?

I can wait that long to publish a new joke. I'd be a little annoyed if I had to wait until the next build to see my favorites. So far, `localStorage` has worked great for that, as long as I stick to one browser on one device.

Now, let's say I'm at lunch with some friends. I pull out my phone to share all the great jokes I saved on my laptop. (This may explain why I don't get invited to lunch.)

I'd like to sign in and have my favorites follow me around. Here's one way we could do that with [MongoDB Atlas](https://www.mongodb.com/docs/atlas/).

1. When I click **Favorite**, the JavaScript in my browser sends the joke's slug to an API.
2. The API figures out who I am from my signed-in session and saves a document in a MongoDB collection named `favorites`.
3. When I sign in on my phone, the browser requests my favorites from the API and turns the appropriate buttons green.

Here's what one of those documents might look like, minus the `_id` MongoDB adds.

```json
{
  "userId": "david",
  "jokeSlug": "cheese"
}
```

A [unique index](https://www.mongodb.com/docs/manual/core/index-unique/) on the combination of `userId` and `jokeSlug` keeps me from favoriting the same joke twice. I can also ask MongoDB to count how many folks have favorited each joke. Now we can have a *Top 10* list!

The API could be a serverless function. That's where I'd check permissions and read my MongoDB connection string from an environment variable. The CDN can still serve the same home page to everyone. The response containing *your* favorites should be private.

What if we want folks to submit their own jokes? I'd save those in MongoDB, too. I could review the submissions, approve the ones that make me groan, and [query MongoDB](https://www.mongodb.com/docs/drivers/node/current/crud/query/retrieve/) for the approved jokes when I build the site. A little Node.js script could write the results to the very same `jokes.json` file we're using now. We wouldn't have to change either template!

## What else can you build with SiteSquatch?

Let's say you're putting together a website for a conference. Replace `jokes.json` with `sessions.json`. Our home page becomes the schedule, and our joke template becomes the session details page.

Now, one of your speakers emails you to let you know you've misspelled their name. How many places do you have to fix it? If the schedule, session pages, and speaker bios all use the same [speaker data](https://sitesquatch.dev/docs/templates/), you fix it in one place and rebuild the site.

One of the things I like about SiteSquatch is I can use whatever makes sense for the content I'm working with. I wouldn't want to write this entire blog post in a JSON string! I can write the session descriptions in Markdown, keep the speaker information in JSON, and use Edge.js to put the two together.

"What time does the workshop start?" and "Are there any seats left in the workshop?" sound like pretty similar questions. There's a big difference if you and I both try to register for the last seat!

For a small workshop, I could keep the capacity and the list of registered attendees in one MongoDB document. My API could add you to the list *only if* there's still room and you're not already registered. MongoDB [checks the condition as part of the update](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/). If you get the last seat, my update won't match. Checking the number of seats in one request and adding my name in another could get us both in trouble.

Here are a few more examples of what you can build with SiteSquatch.

* **Illustration portfolios.** I have [quite a few illustrations](/illustrations/) on this site. I can use a plain old `<img>` tag and let the [image plugin](https://sitesquatch.dev/docs/images/) generate multiple sizes and formats for me. Imagine having to resize all 365 illustrations by hand!
* **Documentation.** Run `npx ssqch init my-docs --starter docs` to create a [documentation site](https://sitesquatch.dev/docs/field-guide/#starter-options). Change the order of the pages in one YAML file and the sidebar, breadcrumbs, and previous and next links all change with it. The production build even adds full-text search using Pagefind!
* **Searchable directories.** Try [finding a campground that allows dogs](https://sitesquatch.dev/examples/searchable-directory/). SiteSquatch builds the pages, and JavaScript in your browser filters the list. Sound familiar?

And if you'd like to see an example of a static website that uses MongoDB, you're looking at one! [Ask my AI agent a question](/building-an-ai-agent-for-my-website/). A Netlify Function searches MongoDB Atlas for relevant content, and MongoDB keeps up with our conversation. Meanwhile, SiteSquatch hasn't had to rebuild a single page.

## Add another joke and rebuild your site

Let's add a joke and see exactly what changes. First, build the site into a folder named `before` so we have something to compare against.

```sh
npx ssqch build --output before
```

Don't worry, SiteSquatch won't try to build the `before` folder. It only reads `src`.

Now add a joke to `src/_data/jokes.json`. Give it a unique slug. Add a comma after the last joke and paste this one after it.

```json
  {
    "slug": "bicycle",
    "question": "Why did the bicycle fall over?",
    "answer": "It was two tired!"
  }
```

Rebuild the site, and then ask SiteSquatch to compare the two builds.

```sh
npx ssqch build
npx ssqch diff before dist
```

The full report is longer, so I trimmed it a bit (that's what the `...` lines are).

```text
...
Added (1)
  + /jokes/bicycle/

Changed (1)
  ~ /  (text and markup)
      @ under "The Daily Groan"
      + <li>
      + <a href="/jokes/bicycle/">
      + Why did the bicycle fall over?
      + </a>
      + <details hidden>
      + <summary>
      + <strong>
      + Joke of the day
      + </strong>
      +  
      ... 16 more changed lines (--lines 0 shows all)
...
Changes found: 2 pages (1 changed, 1 added, 0 removed); 2 pages and 0 other files are the same. The stump has moved.
```

There's our bicycle joke! One more HTML file and a new link on the home page, all without touching either template. (The home page also picks up the joke of the day markup and the **Favorite** button for the new joke, since they're in the loop.) The two pages you didn't touch are listed as the same.

Changing a slug is a good way to see the other side. Everyone who saved or shared a link to that joke is counting on that URL! Build into `before` again, rename `cheese` to `nacho`, and build into an empty folder with `npx ssqch build --output after`. Then run `npx ssqch diff before after`. There's `/jokes/nacho/` under **Added**, and `/jokes/cheese/` under **Removed**.

Why the empty folder? If you rebuild into `dist`, the old cheese page is still sitting there, so the diff won't show it as removed. The build warns you about it with a `Stale` line.

When you're done, delete the `before` and `after` folders. And if you've got a really good dad joke, please send it my way. I'd hate to run out of material before lunch.
