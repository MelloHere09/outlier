<p align="center"><img src="docs/banner.jpg" alt="Outlier. It studies viral videos. Then it writes yours." width="100%"></p>

<p align="center">
<img alt="Python 3.9+" src="https://img.shields.io/badge/Python-3.9%2B-4f76ff?style=for-the-badge&labelColor=0a0f1f">
<img alt="Nothing to install" src="https://img.shields.io/badge/pip_installs-0-5fe3a8?style=for-the-badge&labelColor=0a0f1f">
<img alt="Scripts by Claude" src="https://img.shields.io/badge/Scripts_by-Claude-d97757?style=for-the-badge&labelColor=0a0f1f">
<img alt="About $0.18 a run" src="https://img.shields.io/badge/Per_run-~%240.18-ffd21f?style=for-the-badge&labelColor=0a0f1f">
</p>

# This AI replaces your $100K/Year Marketing team

What used to take 100+ hours & a full team…<br>
Now takes 10 seconds.

![Outlier running, sped up](docs/demo.gif)

<sub>Sped-up replay of a real run. Northside Coffee is a sample brand. <a href="docs/demo.mp4">Watch it in full quality</a>.</sub>

---

Most brands are stuck in the same loop:

→ Guess what to film<br>
→ Copy whatever has the most views<br>
→ Wonder why it flopped

But a big account can get a million views on an average video. Outlier hunts for **small accounts with huge views**, works out why each video landed, and writes a new one for your brand.

## How it works

```mermaid
flowchart LR
  A["1 · Scrape<br/>Apify"] --> B["2 · Rank<br/>Python"] --> C["3 · Listen<br/>Apify"] --> D["4 · Write<br/>Claude"] --> E["5 · Check<br/>Python"]
  classDef step fill:#111830,stroke:#4f76ff,color:#eef2ff
  classDef last fill:#111830,stroke:#ffd21f,color:#eef2ff
  class A,B,C,D step
  class E last
```

1️⃣ **Scrape.** Pulls the most-liked TikToks in your niche, with TikTok's own subtitles.

2️⃣ **Rank.** Score = views ÷ followers. Accounts under 1,000 followers count as 1,000. Videos with almost no speech can't win, because there is no script to learn from.

3️⃣ **Listen.** Reads 15 comments on each winner. Commenter names are never saved.

4️⃣ **Write.** Claude finds three reasons the video worked, then writes an original script from your brief.

5️⃣ **Check.** Plain code, not AI, checks that every quote exists in the source, that no long phrase was copied, that the length fits, and that no customer claim or number (written in digits) is missing from your brief.

## What you get

| | |
|---|---|
| ![Pipeline](docs/pipeline.png) **Pipeline.** Every step, live, with an activity log | ![Outlier map](docs/map.png) **Outlier map.** Views against followers. Winners light up |
| ![Scripts](docs/scripts.png) **Scripts.** One new script per outlier | ![Storyboard](docs/storyboard.png) **Storyboard.** Every line linked to a reason |

Every script comes with:

- 3 hooks to pick from
- A shot-by-shot storyboard
- The reasons the original worked
- A caption and hashtags
- Facts to confirm before you film

That last list can miss things, so read the script yourself too.

## Start

You need Python 3.9 or newer, [Claude Code](https://claude.com/claude-code), and a free [Apify](https://apify.com) account. Tested on a Mac.

1️⃣ **Get the code**

```bash
git clone https://github.com/MelloHere09/outlier.git
cd outlier
```

2️⃣ **Connect Apify.** Copy your token from Apify's settings into a file named `.env`:

```bash
cp .env.example .env      # then open .env and paste your token
```

3️⃣ **Sign in to Claude Code.** Run `claude` once. It writes the scripts on your Claude plan.

4️⃣ **Launch**

```bash
python3 server.py         # opens http://localhost:4173
```

On a Mac you can double-click `Start Outlier.command` instead. Then press **New run**.

## What a run costs

About $0.18 of Apify credit for 24 videos and 60 comments, and about four minutes. Apify's free plan gives $5 a month.

Each run has a hard spending cap and is refused if you don't have enough credit. Replaying a saved run is free.

## Good to know

- **A run stopped halfway?** Press "Continue this run". You won't pay for the scrape again.
- **Your data stays with you.** The app only answers to your own computer. `.env` and `runs/` are never committed.
- **Recording a clip?** Thumbnails show real people. Blur their faces before you post.

## Inside

```
outlier/
┣ server.py              the local web app
┣ pipeline.py            the five steps
┣ web/app.js             the interface, in plain JavaScript
┣ web/style.css          the look
┣ web/index.html         the page itself
┣ Start Outlier.command  double-click launcher for Mac
┗ docs/                  pictures for this page
```

<sub>Built with Claude Code. Not affiliated with TikTok, Apify or Anthropic. The Archivo font is under the <a href="web/fonts/OFL.txt">SIL Open Font License</a>.</sub>
