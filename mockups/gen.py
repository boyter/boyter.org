#!/usr/bin/env python3
"""Generate 10 standalone design mockups for boyter.org.

Each design gets a directory with index.html (home / post list) and
post.html (a real article). Everything is self-contained (inline CSS,
no external assets) so files can be opened directly or served.

Usage: python3 gen.py   (run from the mockups directory or repo root)
"""
import os

# ---------------------------------------------------------------- content --

POSTS = [
    ("2026-08-23", "Sloc Cloc and Code 4.0 (scc) &mdash; Finding the files that need the most attention"),
    ("2026-07-21", "Fortified Wines &mdash; The underappreciated drink"),
    ("2025-05-06", "Code Search Ranking: A Benchmark Across 4 Tools and 41 Queries"),
    ("2024-05-27", "Improving lc's performance &mdash; Optimising the hell out of a Go application"),
    ("2023-05-16", "How to start a Go project in 2023"),
    ("2022-11-22", "Building a custom code search index in Go for searchcode.com"),
    ("2018-11-27", "Expert Excuses for Not Writing Unit Tests"),
    ("2018-09-19", "Sloc Cloc and Code Revisited &mdash; Optimizing an already fast Go application"),
    ("2018-04-16", "Sloc Cloc and Code &mdash; What happened on the way to faster Cloc"),
    ("2017-05-08", "Identify software licenses in Python using vector space search &amp; ngram keywords"),
]

def home_content():
    items = "\n".join(
        f'      <li><span class="date">{d}</span><a href="post.html">{t}</a></li>'
        for d, t in POSTS
    )
    return f"""
      <h1 class="page-title">Recent posts</h1>
      <ul class="post-list">
{items}
      </ul>
"""

POST_ARTICLE = """
      <article class="post">
        <h1 class="post-title">Improving lc's performance &mdash; Optimising the hell out of a Go application</h1>
        <div class="post-meta"><span class="date">2024-05-27</span><span class="sep">&middot;</span><span>1,400 words</span></div>
        <p><a href="#">https://blog.sourced.tech/post/gld/</a></p>
        <p>Oh its on now. I can take a log of what I learn from optimising <a href="#">sloc cloc and code</a> and apply it here.</p>
        <p>Called out publicly. Its on now anonymous internet person, this slight against my honour cannot be bourne! To be honest I was starting to add license checking into <a href="#">searchcode</a> and was looking through how I implemented anyway.</p>
        <h2>Walking the tree</h2>
        <p>In the main.go entrypoint it has the following.</p>
        <pre><code>wg.Add(nargs)
for i, arg := range args {
    go func(i int, arg string) {
        defer wg.Done()
        matches, err := process(arg)
        res := result{Arg: arg, Matches: matches, Err: err}
        results &lt;- res
    }(i, arg)
}</code></pre>
        <blockquote><p>In my defence, License Checker (<code>lc</code>) was never designed to be fast. In fact as it came from a Python script, any performance improvements were a result of moving to Go and not though me trying to be clever.</p></blockquote>
        <p>One thing I did was download the source of <em>license-detector</em> and have a trawl through the code to determine what they were doing differently (isn't free/open source software wonderful). The first thing I noticed was how they walk the file tree.</p>
        <ul>
          <li>Parallel walks instead of sequential ones</li>
          <li>Avoiding <code>stat()</code> where a <code>readdir</code> will do</li>
          <li>Batching results into buffered channels</li>
        </ul>
        <h2>Results</h2>
        <p>The end result was a 3.2x improvement on the same corpus, using half the memory. Full numbers and remaining ideas below.</p>
      </article>
"""

SKELETON = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE}</title>
<style>
/* ============================================================
   {NAME} &mdash; design mockup for boyter.org (option {NUM})
   {BLURB}
   ============================================================ */
{CSS}
</style>
</head>
<body>
<div class="page">
  <header class="site-header">
    <div class="masthead">
      <a class="site-title" href="index.html">Ben E. C. Boyter</a>
      <div class="site-tag">Code, performance, search &amp; the occasional rant</div>
    </div>
    <nav class="site-nav">
      <a href="index.html">Posts</a>
      <a href="#">About</a>
      <a href="#">Talks</a>
      <a href="#">Hexic</a>
      <a href="#">RSS</a>
    </nav>
  </header>
  <div class="layout">
    <main class="content">
{CONTENT}
    </main>
    <aside class="sidebar">
      <div class="side-card about-card">
        <h3>About</h3>
        <p>I'm Ben Boyter. I build things that count code, search it and make it faster. Creator of <code>scc</code>, <code>cs</code> and searchcode.</p>
      </div>
      <div class="side-card links-card">
        <h3>Elsewhere</h3>
        <ul>
          <li><a href="#">GitHub</a></li>
          <li><a href="#">Mastodon</a></li>
          <li><a href="#">RSS feed</a></li>
        </ul>
      </div>
    </aside>
  </div>
  <footer class="site-footer">
    <p>&copy; Ben Boyter &middot; Built with Hugo &middot; <a href="#">RSS</a></p>
  </footer>
</div>
</body>
</html>
"""

# ------------------------------------------------------------------ designs --

DESIGNS = []

DESIGNS.append(dict(
    slug="01-paper",
    name="Paper",
    blurb="Quiet literary minimalism. Serif type, generous whitespace, hairline rules. Closest cousin of the current site, but calmer.",
    css="""
:root { --ink:#22252a; --muted:#8a8f98; --rule:#e6e4de; --link:#4a3f8c; --bg:#fffefb; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; color:var(--ink); line-height:1.7; font-size:1.05rem; }
.page { max-width:44rem; margin:0 auto; padding:3.5rem 1.5rem 4rem; }
.site-header { text-align:center; margin-bottom:3.5rem; }
.site-title { font-size:1.35rem; letter-spacing:.02em; color:var(--ink); text-decoration:none; font-variant:small-caps; }
.site-tag { color:var(--muted); font-style:italic; font-size:.95rem; margin-top:.35rem; }
.site-nav { margin-top:1.25rem; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:.6rem 0; display:flex; justify-content:center; gap:2rem; font-size:.9rem; }
.site-nav a { color:var(--muted); text-decoration:none; letter-spacing:.08em; text-transform:uppercase; font-size:.78rem; }
.site-nav a:hover { color:var(--ink); }
.sidebar { display:none; }
.page-title { font-size:1rem; font-variant:small-caps; letter-spacing:.1em; color:var(--muted); text-align:center; font-weight:normal; margin-bottom:1.75rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.25rem; align-items:baseline; padding:.65rem 0; border-bottom:1px solid var(--rule); }
.post-list li:last-child { border-bottom:none; }
.date { font-family:'Courier New',monospace; font-size:.8rem; color:var(--muted); flex-shrink:0; width:9ch; }
.post-list a { color:var(--ink); text-decoration:none; }
.post-list a:hover { color:var(--link); }
.post-title { font-size:1.9rem; line-height:1.3; font-weight:normal; margin-bottom:.5rem; }
.post-meta { color:var(--muted); font-size:.85rem; margin-bottom:2.25rem; font-family:'Courier New',monospace; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.3rem; font-weight:normal; margin:2.25rem 0 .75rem; }
p { margin-bottom:1.15rem; }
a { color:var(--link); }
blockquote { margin:1.75rem 0; padding:0 1.5rem; color:#555; font-style:italic; border-left:2px solid var(--rule); }
pre { background:#f7f6f2; padding:1rem 1.25rem; overflow-x:auto; margin:0 0 1.5rem; font-size:.85rem; line-height:1.5; }
code { font-family:'Courier New',monospace; font-size:.9em; }
pre code { background:none; }
ul { margin:0 0 1.25rem 1.25rem; }
.site-footer { margin-top:4rem; padding-top:1.25rem; border-top:1px solid var(--rule); text-align:center; color:var(--muted); font-size:.85rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="02-terminal",
    name="Terminal",
    blurb="Lives in a terminal, sites it shows. Phosphor green on black, monospace everything, prompt-style chrome.",
    css="""
:root { --bg:#0a0f0a; --fg:#9fd8a0; --bright:#33ff77; --dim:#3f6b46; --rule:#1c2f1f; --amber:#ffcc55; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace; background:var(--bg); color:var(--fg); line-height:1.65; font-size:.95rem; }
.page { max-width:52rem; margin:0 auto; padding:2rem 1.25rem 3rem; }
.site-header { border:1px solid var(--rule); padding:1rem 1.25rem; margin-bottom:2rem; }
.site-title { color:var(--bright); text-decoration:none; font-weight:bold; font-size:1.15rem; }
.site-title::before { content:'$ '; color:var(--dim); }
.site-title:hover { text-decoration:underline; }
.site-tag { color:var(--dim); margin-top:.25rem; }
.site-tag::before { content:'// '; }
.site-nav { margin-top:.9rem; display:flex; gap:1.5rem; flex-wrap:wrap; }
.site-nav a { color:var(--fg); text-decoration:none; }
.site-nav a::before { content:'./'; color:var(--dim); }
.site-nav a:hover { color:var(--bright); text-decoration:underline; }
.sidebar { display:none; }
.page-title { font-size:1rem; color:var(--amber); font-weight:normal; margin-bottom:1.25rem; }
.page-title::before { content:'ls -t posts/'; color:var(--dim); }
.post-list { list-style:none; padding:0; border:1px solid var(--rule); }
.post-list li { display:flex; gap:1rem; padding:.5rem 1rem; border-bottom:1px dashed var(--rule); }
.post-list li:last-child { border-bottom:none; }
.post-list li:hover { background:#101810; }
.date { color:var(--dim); flex-shrink:0; }
.post-list a { color:var(--fg); text-decoration:none; }
.post-list a:hover { color:var(--bright); }
.post-title { color:var(--bright); font-size:1.3rem; margin-bottom:.35rem; }
.post-title::before { content:'# '; color:var(--dim); }
.post-meta { color:var(--dim); margin-bottom:2rem; }
.content h2 { color:var(--amber); font-size:1.05rem; margin:2rem 0 .75rem; font-weight:normal; }
.content h2::before { content:'## '; color:var(--dim); }
p { margin-bottom:1.1rem; }
a { color:var(--bright); }
blockquote { border-left:2px solid var(--dim); margin:1.5rem 0; padding:.25rem 1.25rem; color:#7fb383; }
pre { background:#0d150d; border:1px solid var(--rule); padding:1rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.5; }
code { font-size:.9em; color:#c9e8cb; }
ul { margin:0 0 1.25rem; padding-left:1.5rem; }
ul li::marker { content:'> '; color:var(--dim); }
.site-footer { margin-top:3rem; padding-top:1rem; border-top:1px solid var(--rule); color:var(--dim); font-size:.85rem; }
.site-footer a { color:var(--dim); }
"""))

DESIGNS.append(dict(
    slug="03-broadsheet",
    name="Broadsheet",
    blurb="Newspaper front page. Centred masthead with double rules, small-caps nav, dense justified list, right-aligned folios.",
    css="""
:root { --ink:#1a1a18; --muted:#6d6a60; --rule:#1a1a18; --bg:#f7f4ec; --paper:#fdfbf5; --accent:#8c2f17; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; color:var(--ink); background:var(--paper); line-height:1.6; font-size:1rem; }
.page { max-width:56rem; margin:1.5rem auto; padding:0 2rem 3rem; background:var(--paper); box-shadow:0 0 0 1px #ddd8ca; }
.site-header { text-align:center; padding:1.75rem 0 0; }
.site-title { font-size:3rem; color:var(--ink); text-decoration:none; letter-spacing:.01em; }
.site-tag { font-variant:small-caps; letter-spacing:.35em; color:var(--muted); font-size:.8rem; margin:.5rem 0 1rem; }
.site-nav { display:flex; justify-content:center; gap:2.25rem; padding:.65rem 0; border-top:3px double var(--rule); border-bottom:1px solid var(--rule); }
.site-nav a { color:var(--ink); text-decoration:none; font-variant:small-caps; letter-spacing:.15em; font-size:.85rem; }
.site-nav a:hover { color:var(--accent); }
.sidebar { display:none; }
.page-title { text-align:center; font-variant:small-caps; letter-spacing:.3em; font-weight:normal; font-size:.95rem; color:var(--muted); margin:1.75rem 0 .5rem; }
.page-title::after { content:''; display:block; width:4rem; border-top:1px solid var(--rule); margin:.75rem auto 0; }
.post-list { list-style:none; padding:0; margin-top:1rem; }
.post-list li { display:flex; gap:1rem; align-items:baseline; padding:.7rem 0; border-bottom:1px solid #d8d2c2; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.12rem; flex:1; }
.post-list a:hover { color:var(--accent); }
.date { font-family:Georgia,serif; font-style:italic; color:var(--muted); font-size:.85rem; order:2; flex-shrink:0; }
.post-title { font-size:2.1rem; text-align:center; line-height:1.25; margin:2rem auto 0; max-width:36rem; }
.post-meta { text-align:center; font-style:italic; color:var(--muted); margin:.75rem 0 2rem; font-size:.9rem; }
.post-meta .sep { margin:0 .6em; }
.content h2 { font-size:1.35rem; margin:2rem 0 .75rem; text-align:center; font-variant:small-caps; letter-spacing:.05em; }
.content p { margin-bottom:1.1rem; text-align:justify; }
a { color:var(--accent); }
blockquote { margin:1.5rem 2rem; font-style:italic; text-align:center; color:#4c4a42; }
pre { background:#f1ede1; padding:1rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.5; }
pre,code { font-family:'Courier New',monospace; }
ul { margin:0 0 1.25rem 2rem; }
.site-footer { margin-top:3rem; padding:1rem 0 0; border-top:3px double var(--rule); text-align:center; color:var(--muted); font-size:.8rem; font-variant:small-caps; letter-spacing:.2em; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="04-swiss",
    name="Swiss / Brutalist",
    blurb="International typographic style. Huge black type, heavy rules, one red accent, numbered index rows. High contrast, zero decoration.",
    css="""
:root { --ink:#111; --muted:#767676; --rule:#111; --red:#e63329; --bg:#fff; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:'Helvetica Neue',Helvetica,Arial,sans-serif; color:var(--ink); background:var(--bg); line-height:1.5; font-size:1rem; }
.page { max-width:64rem; margin:0 auto; padding:0 2rem 4rem; }
.site-header { display:flex; justify-content:space-between; align-items:flex-end; gap:2rem; flex-wrap:wrap; padding:2rem 0 1.25rem; border-bottom:6px solid var(--rule); }
.site-title { font-size:clamp(2.2rem,6vw,4.2rem); font-weight:800; letter-spacing:-.03em; line-height:.95; color:var(--ink); text-decoration:none; text-transform:uppercase; }
.site-tag { color:var(--muted); font-size:.85rem; text-transform:uppercase; letter-spacing:.1em; margin-top:.6rem; }
.site-nav { display:flex; gap:0; }
.site-nav a { color:var(--ink); text-decoration:none; text-transform:uppercase; font-size:.8rem; letter-spacing:.1em; padding:.6rem 1rem; border:2px solid var(--rule); border-left:none; }
.site-nav a:first-child { border-left:2px solid var(--rule); }
.site-nav a:hover { background:var(--red); color:#fff; border-color:var(--red); }
.sidebar { display:none; }
.page-title { font-size:.85rem; text-transform:uppercase; letter-spacing:.25em; color:var(--muted); margin:3rem 0 0; font-weight:700; }
.post-list { list-style:none; padding:0; margin-top:1rem; counter-reset:idx; }
.post-list li { display:flex; gap:1.5rem; align-items:baseline; padding:1rem 0; border-bottom:2px solid var(--rule); counter-increment:idx; }
.post-list li::before { content:counter(idx,decimal-leading-zero); font-weight:800; color:var(--red); font-size:.9rem; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.35rem; font-weight:700; letter-spacing:-.01em; flex:1; }
.post-list a:hover { background:var(--ink); color:#fff; }
.date { color:var(--muted); font-size:.85rem; text-transform:uppercase; letter-spacing:.08em; flex-shrink:0; }
.post-title { font-size:clamp(2rem,5vw,3.4rem); font-weight:800; letter-spacing:-.03em; line-height:1.02; margin:2.5rem 0 1rem; max-width:22ch; }
.post-meta { display:inline-block; background:var(--ink); color:#fff; padding:.3rem .8rem; font-size:.8rem; text-transform:uppercase; letter-spacing:.1em; margin-bottom:2.5rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.6rem; font-weight:800; letter-spacing:-.02em; margin:2.75rem 0 1rem; padding-bottom:.4rem; border-bottom:3px solid var(--rule); }
p { margin-bottom:1.2rem; max-width:65ch; }
a { color:var(--red); }
blockquote { border-left:8px solid var(--red); margin:2rem 0; padding:.25rem 1.5rem; font-size:1.15rem; font-weight:600; }
pre { background:var(--ink); color:#fff; padding:1.25rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.5; }
code { font-family:'Courier New',monospace; font-size:.9em; }
pre code { color:inherit; }
ul { margin:0 0 1.5rem; padding-left:1.25rem; max-width:65ch; }
li { margin:.35rem 0; }
li::marker { color:var(--red); font-weight:800; }
.site-footer { margin-top:5rem; padding-top:1rem; border-top:6px solid var(--rule); font-size:.8rem; text-transform:uppercase; letter-spacing:.1em; color:var(--muted); }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="05-cream",
    name="Cream (Written-by)",
    blurb="Long-form reading first. Warm paper background, big serif, huge line height, links that whisper. The 'I just write' aesthetic.",
    css="""
:root { --bg:#faf6ec; --ink:#3b372e; --muted:#9a927e; --link:#3b372e; --rule:#e8e1cf; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Charter,Georgia,'Bitstream Charter','Sitka Text',Cambria,serif; background:var(--bg); color:var(--ink); line-height:1.85; font-size:1.15rem; }
.page { max-width:40rem; margin:0 auto; padding:4rem 1.5rem 5rem; }
.site-header { margin-bottom:4rem; }
.site-title { font-size:1.05rem; color:var(--muted); text-decoration:none; font-weight:normal; }
.site-title:hover { color:var(--ink); }
.site-tag { display:none; }
.site-nav { margin-top:.35rem; display:flex; gap:1.5rem; font-size:.95rem; }
.site-nav a { color:var(--muted); text-decoration:none; }
.site-nav a:hover { color:var(--ink); text-decoration:underline; text-underline-offset:4px; }
.sidebar { display:none; }
.page-title { display:none; }
.post-list { list-style:none; padding:0; }
.post-list li { padding:.9rem 0; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.15rem; }
.post-list a:hover { text-decoration:underline; text-decoration-color:#c9bfa5; text-underline-offset:5px; }
.date { display:block; font-size:.85rem; color:var(--muted); margin-bottom:.1rem; }
.post-title { font-size:2rem; line-height:1.3; margin-bottom:.75rem; }
.post-meta { color:var(--muted); font-size:.9rem; margin-bottom:3rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.35rem; margin:2.75rem 0 1rem; }
p { margin-bottom:1.4rem; }
a { color:var(--link); text-decoration:underline; text-decoration-color:#c9bfa5; text-underline-offset:4px; }
a:hover { text-decoration-color:var(--ink); }
blockquote { margin:2rem 0; padding-left:1.25rem; border-left:3px solid #ddd3b8; color:#6b6552; }
pre { background:#f1ebdc; padding:1.1rem 1.25rem; overflow-x:auto; margin-bottom:1.75rem; font-size:.85rem; line-height:1.6; }
code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.85em; }
ul { margin:0 0 1.5rem; padding-left:1.4rem; }
li { margin:.4rem 0; }
.site-footer { margin-top:5rem; color:var(--muted); font-size:.9rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="06-midnight",
    name="Midnight Cards",
    blurb="Modern dark UI. Floating rounded cards on a deep navy field, gradient accent, soft shadows. Sidebar visible on wide screens.",
    css="""
:root { --bg:#0d1020; --card:#161b30; --card2:#1b2138; --ink:#dfe3f0; --muted:#7c85a3; --rule:#232a45; --accent1:#6d8dff; --accent2:#39d0d8; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Inter,system-ui,'Segoe UI',Roboto,sans-serif; background:radial-gradient(1200px 600px at 80% -10%, #1a2145 0%, var(--bg) 55%); color:var(--ink); line-height:1.65; font-size:1rem; }
.page { max-width:62rem; margin:0 auto; padding:2.5rem 1.5rem 4rem; }
.site-header { display:flex; justify-content:space-between; align-items:center; gap:1.5rem; flex-wrap:wrap; margin-bottom:2.5rem; }
.site-title { font-size:1.4rem; font-weight:800; letter-spacing:-.02em; text-decoration:none; background:linear-gradient(90deg,var(--accent1),var(--accent2)); -webkit-background-clip:text; background-clip:text; color:transparent; }
.site-tag { display:none; }
.site-nav { display:flex; gap:.4rem; }
.site-nav a { color:var(--muted); text-decoration:none; font-size:.9rem; padding:.45rem .9rem; border-radius:999px; }
.site-nav a:hover { color:var(--ink); background:var(--card2); }
.layout { display:grid; grid-template-columns:1fr; gap:1.5rem; }
@media (min-width:900px) { .layout { grid-template-columns:1fr 16rem; } .sidebar { display:block; } }
.content { background:var(--card); border:1px solid var(--rule); border-radius:16px; padding:2rem; box-shadow:0 20px 50px rgba(0,0,0,.35); }
.sidebar { display:none; }
.side-card { background:var(--card); border:1px solid var(--rule); border-radius:16px; padding:1.25rem 1.4rem; margin-bottom:1.25rem; }
.side-card h3 { font-size:.75rem; text-transform:uppercase; letter-spacing:.15em; color:var(--accent2); margin-bottom:.6rem; }
.side-card p,.side-card li { font-size:.9rem; color:var(--muted); }
.side-card ul { list-style:none; padding:0; }
.side-card li { margin:.35rem 0; }
.page-title { font-size:.8rem; text-transform:uppercase; letter-spacing:.2em; color:var(--muted); margin-bottom:1.25rem; }
.post-list { list-style:none; padding:0; display:grid; gap:.6rem; }
.post-list li { background:var(--card2); border:1px solid var(--rule); border-radius:10px; padding:.8rem 1rem; display:flex; gap:1rem; align-items:baseline; }
.post-list li:hover { border-color:var(--accent1); }
.post-list a { color:var(--ink); text-decoration:none; font-weight:600; font-size:.95rem; flex:1; }
.date { font-size:.75rem; color:var(--muted); font-variant-numeric:tabular-nums; flex-shrink:0; }
.post-title { font-size:1.9rem; letter-spacing:-.02em; line-height:1.25; margin-bottom:.75rem; }
.post-meta { color:var(--muted); font-size:.85rem; margin-bottom:2rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.3rem; margin:2.25rem 0 .9rem; }
p { margin-bottom:1.1rem; }
a { color:var(--accent1); }
blockquote { border-left:3px solid var(--accent1); background:rgba(109,141,255,.07); margin:1.5rem 0; padding:.75rem 1.25rem; border-radius:0 10px 10px 0; }
pre { background:#0a0d1a; border:1px solid var(--rule); border-radius:10px; padding:1.1rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.55; }
code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.875em; }
ul { margin:0 0 1.25rem; padding-left:1.4rem; }
.site-footer { margin-top:2.5rem; text-align:center; color:var(--muted); font-size:.85rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="07-retro",
    name="Retro 1997",
    blurb="Nostalgia revival: grey chrome, bevelled borders, tiled starfield, blinking-ish accents. Deliberately anachronistic, weirdly charming.",
    css="""
:root { --chrome:#c0c0c0; --ink:#000; --navy:#000080; --teal:#008080; --hot:#ff00ff; }
* { margin:0; box-sizing:border-box; }
html { background:#000; }
body { font-family:'Times New Roman',Times,serif; color:var(--ink); line-height:1.5; font-size:1.05rem;
  background:repeating-conic-gradient(#000 0% 25%, #111 0% 50%) 0 0/8px 8px; }
.page { max-width:46rem; margin:1.5rem auto; background:var(--chrome); border:3px outset #dfdfdf; padding:0; }
.site-header { background:linear-gradient(90deg,var(--navy),var(--teal)); padding:.9rem 1.2rem; border-bottom:3px ridge #dfdfdf; }
.site-title { font-family:'Comic Sans MS','Comic Sans',cursive; font-size:1.7rem; color:#ffff00; text-decoration:none; text-shadow:2px 2px 0 #000; }
.site-tag { color:#7fffd4; font-family:'Courier New',monospace; font-size:.8rem; }
.site-tag::before { content:'~ '; }
.site-nav { display:flex; gap:.4rem; flex-wrap:wrap; padding:.5rem .8rem; background:#d4d0c8; border-bottom:2px groove #fff; }
.site-nav a { font-family:Arial,Helvetica,sans-serif; font-size:.8rem; color:var(--navy); text-decoration:none; background:var(--chrome); border:2px outset #fff; padding:.15rem .7rem; }
.site-nav a:hover { border-style:inset; background:#ffffcc; }
.sidebar { display:none; }
.page-title { font-family:Arial,sans-serif; font-size:.85rem; background:var(--navy); color:#fff; padding:.2rem .8rem; margin:1rem .8rem 0; display:inline-block; }
.post-list { list-style:none; padding:0 1.2rem; margin:.75rem 0 1rem; }
.post-list li { padding:.35rem 0; border-bottom:1px dotted #808080; }
.post-list li::before { content:'\\25BA\\0020'; color:var(--teal); font-size:.7em; }
.post-list a { color:var(--navy); text-decoration:underline; }
.post-list a:hover { color:var(--hot); background:#ffff00; }
.date { font-family:'Courier New',monospace; font-size:.8rem; color:#444; }
.content { padding:.5rem 1.4rem 1.4rem; }
.post-title { font-family:'Comic Sans MS',cursive; font-size:1.5rem; color:var(--navy); margin:1rem 0 .25rem; }
.post-meta { font-family:'Courier New',monospace; font-size:.8rem; color:#444; margin-bottom:1.25rem; }
.post-meta .sep { margin:0 .4em; }
h2 { font-family:Arial,sans-serif; color:var(--teal); border-bottom:3px double #808080; padding-bottom:.15rem; margin:1.5rem 0 .6rem; }
p { margin-bottom:1rem; }
a { color:var(--navy); }
blockquote { background:#ffffcc; border:2px dashed #cc9900; padding:.6rem 1rem; margin:1rem 0; }
pre { background:#000; color:#0f0; border:3px inset #808080; padding:.8rem; overflow-x:auto; margin-bottom:1.2rem; font-size:.8rem; }
code { font-family:'Courier New',monospace; }
ul { margin:0 0 1.2rem 1.6rem; }
.site-footer { background:#d4d0c8; border-top:2px groove #fff; padding:.6rem; text-align:center; font-family:'Courier New',monospace; font-size:.75rem; }
.site-footer::before { content:'*** Best viewed at 800x600 ***  You are visitor 001337  ***'; display:block; margin-bottom:.4rem; color:#444; }
.site-footer a { color:var(--navy); }
"""))

DESIGNS.append(dict(
    slug="08-glass",
    name="Glass Gradient",
    blurb="Contemporary product-page look. Vivid gradient backdrop, frosted glass panels, soft rounding. Sidebar shown as a right rail.",
    css="""
:root { --ink:#232633; --muted:#6b7085; --rule:rgba(255,255,255,.55); --glass:rgba(255,255,255,.62); --accent:#5b4fe0; }
* { margin:0; box-sizing:border-box; }
html { background:#241b4d; }
body { font-family:Inter,system-ui,'Segoe UI',Roboto,sans-serif; color:var(--ink); line-height:1.65; font-size:1rem;
  background:linear-gradient(135deg,#3b2d7a 0%,#7b4fd8 45%,#d857a0 100%) fixed; }
.page { max-width:62rem; margin:0 auto; padding:2.5rem 1.5rem 4rem; }
.site-header { background:var(--glass); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); border:1px solid var(--rule); border-radius:18px; padding:1rem 1.5rem; margin-bottom:1.75rem; display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap; box-shadow:0 10px 40px rgba(20,10,60,.25); }
.site-title { font-size:1.3rem; font-weight:800; letter-spacing:-.02em; color:var(--ink); text-decoration:none; }
.site-tag { display:none; }
.site-nav { display:flex; gap:1.1rem; }
.site-nav a { color:var(--ink); text-decoration:none; font-size:.9rem; font-weight:500; opacity:.75; }
.site-nav a:hover { opacity:1; text-decoration:underline; text-underline-offset:5px; }
.layout { display:grid; grid-template-columns:1fr; gap:1.5rem; }
@media (min-width:900px) { .layout { grid-template-columns:1fr 17rem; } .sidebar { display:block; } }
.content { background:var(--glass); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); border:1px solid var(--rule); border-radius:18px; padding:2.25rem; box-shadow:0 15px 50px rgba(20,10,60,.3); }
.sidebar { display:none; }
.side-card { background:var(--glass); backdrop-filter:blur(14px); border:1px solid var(--rule); border-radius:18px; padding:1.4rem; margin-bottom:1.25rem; }
.side-card h3 { font-size:.75rem; text-transform:uppercase; letter-spacing:.14em; color:var(--accent); margin-bottom:.5rem; }
.side-card p,.side-card li { font-size:.9rem; color:var(--muted); }
.side-card ul { list-style:none; padding:0; }
.side-card li { margin:.3rem 0; }
.page-title { font-size:.8rem; text-transform:uppercase; letter-spacing:.2em; color:var(--muted); margin-bottom:1rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1rem; align-items:baseline; padding:.85rem .25rem; border-bottom:1px solid rgba(35,38,51,.12); }
.post-list li:last-child { border-bottom:none; }
.post-list a { color:var(--ink); text-decoration:none; font-weight:600; flex:1; }
.post-list a:hover { color:var(--accent); }
.date { font-size:.78rem; color:var(--muted); flex-shrink:0; font-variant-numeric:tabular-nums; }
.post-title { font-size:1.95rem; letter-spacing:-.02em; line-height:1.25; margin-bottom:.7rem; }
.post-meta { color:var(--muted); font-size:.85rem; margin-bottom:2rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.3rem; margin:2.25rem 0 .9rem; }
p { margin-bottom:1.1rem; }
a { color:var(--accent); }
blockquote { border-left:4px solid var(--accent); background:rgba(91,79,224,.08); border-radius:0 12px 12px 0; padding:.75rem 1.25rem; margin:1.5rem 0; }
pre { background:rgba(20,16,50,.85); color:#e8e6ff; border-radius:12px; padding:1.1rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.55; }
code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.875em; }
ul { margin:0 0 1.25rem; padding-left:1.4rem; }
.site-footer { margin-top:2rem; text-align:center; color:rgba(255,255,255,.85); font-size:.85rem; text-shadow:0 1px 6px rgba(0,0,0,.3); }
.site-footer a { color:#fff; }
"""))

DESIGNS.append(dict(
    slug="09-scholar",
    name="Scholar Margin",
    blurb="Academic paper energy with a modern web body. Wide measure, marginal metadata, small-caps headings, footnote-style restraint.",
    css="""
:root { --ink:#2a2a28; --muted:#84817a; --rule:#ddd9d0; --link:#1d4ed8; --bg:#ffffff; --margin-col:#f7f5f1; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Palatino,'Palatino Linotype','Book Antiqua',Georgia,serif; color:var(--ink); line-height:1.75; font-size:1.02rem; }
.page { max-width:72rem; margin:0 auto; padding:3rem 2rem 4rem; }
.site-header { margin-bottom:3rem; }
.site-title { font-size:1.6rem; color:var(--ink); text-decoration:none; font-weight:normal; letter-spacing:.01em; }
.site-tag { color:var(--muted); font-size:.9rem; font-style:italic; }
.site-nav { margin-top:1rem; display:flex; gap:1.75rem; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:.5rem 0; }
.site-nav a { color:var(--muted); text-decoration:none; font-variant:small-caps; letter-spacing:.1em; font-size:.85rem; }
.site-nav a:hover { color:var(--link); }
.sidebar { display:none; }
.content { max-width:36rem; margin-left:6rem; }
@media (max-width:800px) { .content { margin-left:0; } }
.page-title { font-variant:small-caps; letter-spacing:.18em; font-weight:normal; font-size:.9rem; color:var(--muted); margin-bottom:1.5rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.5rem; align-items:baseline; padding:.6rem 0; border-bottom:1px solid var(--rule); }
.post-list a { color:var(--ink); text-decoration:none; }
.post-list a:hover { color:var(--link); }
.date { font-size:.78rem; color:var(--muted); letter-spacing:.06em; flex-shrink:0; width:9ch; font-variant:small-caps; }
.post-title { font-size:1.7rem; line-height:1.35; font-weight:normal; margin-bottom:.4rem; }
.post-meta { font-size:.82rem; color:var(--muted); margin-bottom:2.5rem; letter-spacing:.04em; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-variant:small-caps; letter-spacing:.08em; font-size:1.15rem; font-weight:normal; margin:2.5rem 0 1rem; }
p { margin-bottom:1.1rem; text-align:justify; }
a { color:var(--link); }
blockquote { margin:1.75rem 0; padding-left:1.4rem; border-left:1px solid var(--rule); color:#57544e; font-style:italic; }
pre { background:var(--margin-col); border:1px solid var(--rule); padding:1rem 1.2rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.82rem; line-height:1.55; }
code { font-family:'Courier New',monospace; font-size:.85em; }
ul { margin:0 0 1.3rem; padding-left:1.3rem; }
.site-footer { margin-top:4rem; padding-top:1rem; border-top:1px solid var(--rule); color:var(--muted); font-size:.82rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="10-solarized",
    name="Solarized Classic",
    blurb="The beloved palette: warm cream, teal-blue links, gold headings. Classic two-column blog with sidebar, tag pills and mono metadata.",
    css="""
:root { --bg:#fdf6e3; --bg2:#eee8d5; --ink:#073642; --muted:#93a1a1; --link:#268bd2; --gold:#b58900; --orange:#cb4b16; --rule:#e3dcc3; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg2); }
body { font-family:system-ui,-apple-system,'Segoe UI',sans-serif; background:var(--bg); color:var(--ink); line-height:1.65; font-size:1rem; }
.page { max-width:66rem; margin:0 auto; background:var(--bg); box-shadow:0 0 0 1px var(--rule), 0 0 40px rgba(0,0,0,.05); }
.site-header { background:var(--ink); padding:1.4rem 2rem; display:flex; justify-content:space-between; align-items:center; gap:1rem; flex-wrap:wrap; }
.site-title { color:#fdf6e3; text-decoration:none; font-size:1.3rem; font-weight:700; }
.site-title::before { content:'\\25CF '; color:var(--gold); font-size:.7em; vertical-align:.15em; }
.site-tag { display:none; }
.site-nav { display:flex; gap:1.4rem; }
.site-nav a { color:#93a1a1; text-decoration:none; font-size:.9rem; }
.site-nav a:hover { color:#fdf6e3; }
.layout { display:grid; grid-template-columns:1fr; }
@media (min-width:880px) { .layout { grid-template-columns:1fr 15rem; } .sidebar { display:block; background:var(--bg2); } }
.content { padding:2.25rem 2.5rem 3rem; min-width:0; }
.sidebar { display:none; padding:2.25rem 1.5rem 3rem; border-left:1px solid var(--rule); }
.side-card { margin-bottom:2rem; }
.side-card h3 { font-size:.75rem; text-transform:uppercase; letter-spacing:.16em; color:var(--gold); margin-bottom:.6rem; }
.side-card p,.side-card li { font-size:.88rem; }
.side-card ul { list-style:none; padding:0; }
.side-card li { margin:.35rem 0; }
.page-title { font-size:.8rem; text-transform:uppercase; letter-spacing:.2em; color:var(--muted); margin-bottom:1.25rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.25rem; align-items:baseline; padding:.7rem 0; border-bottom:1px solid var(--rule); }
.post-list li:last-child { border-bottom:none; }
.post-list a { color:var(--link); text-decoration:none; font-weight:500; flex:1; }
.post-list a:hover { text-decoration:underline; }
.date { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.78rem; color:var(--muted); flex-shrink:0; }
.post-title { font-size:1.8rem; line-height:1.3; color:var(--ink); margin-bottom:.5rem; }
.post-meta { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.8rem; color:var(--muted); margin-bottom:2.25rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.25rem; color:var(--gold); margin:2.25rem 0 .9rem; }
p { margin-bottom:1.1rem; }
a { color:var(--link); }
blockquote { border-left:4px solid var(--gold); background:var(--bg2); padding:.75rem 1.25rem; margin:1.5rem 0; border-radius:0 6px 6px 0; }
pre { background:#002b36; color:#93a1a1; padding:1.1rem 1.25rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.55; border-radius:6px; }
pre code { color:inherit; }
code { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.875em; background:var(--bg2); padding:.1em .35em; border-radius:4px; }
pre code { background:none; padding:0; }
ul { margin:0 0 1.25rem; padding-left:1.4rem; }
.site-footer { background:var(--ink); color:#93a1a1; padding:1rem 2rem; font-size:.85rem; }
.site-footer a { color:#b58900; }
"""))

DESIGNS.append(dict(
    slug="11-evening-edition",
    name="Evening Edition",
    blurb="Broadsheet after dark. Same newspaper bones as #03 but ink-on-black with gold accents, for night reading.",
    css="""
:root { --bg:#12100d; --paper:#1a1713; --ink:#e9e1cf; --muted:#9a9080; --rule:#3d372c; --accent:#d9a441; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; color:var(--ink); background:var(--paper); line-height:1.6; font-size:1rem; }
.page { max-width:56rem; margin:1.5rem auto; padding:0 2rem 3rem; background:var(--paper); box-shadow:0 0 0 1px #2c2820, 0 20px 60px rgba(0,0,0,.5); }
.site-header { text-align:center; padding:1.75rem 0 0; }
.site-title { font-size:2.9rem; color:var(--ink); text-decoration:none; }
.site-tag { font-variant:small-caps; letter-spacing:.35em; color:var(--accent); font-size:.8rem; margin:.5rem 0 1rem; }
.site-nav { display:flex; justify-content:center; gap:2.25rem; padding:.65rem 0; border-top:3px double var(--rule); border-bottom:1px solid var(--rule); }
.site-nav a { color:var(--ink); text-decoration:none; font-variant:small-caps; letter-spacing:.15em; font-size:.85rem; }
.site-nav a:hover { color:var(--accent); }
.sidebar { display:none; }
.page-title { text-align:center; font-variant:small-caps; letter-spacing:.3em; font-weight:normal; font-size:.95rem; color:var(--muted); margin:1.75rem 0 .5rem; }
.page-title::after { content:''; display:block; width:4rem; border-top:1px solid var(--rule); margin:.75rem auto 0; }
.post-list { list-style:none; padding:0; margin-top:1rem; }
.post-list li { display:flex; gap:1rem; align-items:baseline; padding:.65rem 0; border-bottom:1px solid #2c2820; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.1rem; flex:1; }
.post-list a:hover { color:var(--accent); }
.date { font-style:italic; color:var(--muted); font-size:.85rem; order:2; flex-shrink:0; }
.post-title { font-size:2rem; text-align:center; line-height:1.25; margin:2rem auto 0; max-width:34rem; }
.post-meta { text-align:center; font-style:italic; color:var(--muted); margin:.75rem 0 2rem; font-size:.9rem; }
.post-meta .sep { margin:0 .6em; }
.content h2 { font-size:1.3rem; margin:2rem 0 .75rem; text-align:center; font-variant:small-caps; letter-spacing:.05em; color:var(--accent); }
.content p { margin-bottom:1.05rem; }
a { color:var(--accent); }
blockquote { margin:1.5rem 2rem; font-style:italic; text-align:center; color:#b8ae99; border-left:none; border-top:1px solid var(--rule); border-bottom:1px solid var(--rule); padding:1rem 0; }
pre { background:#121009; padding:1rem; overflow-x:auto; margin-bottom:1.5rem; font-size:.85rem; line-height:1.5; }
pre,code { font-family:'Courier New',monospace; }
ul { margin:0 0 1.25rem 2rem; }
.site-footer { margin-top:3rem; padding:1rem 0 0; border-top:3px double var(--rule); text-align:center; color:var(--muted); font-size:.8rem; font-variant:small-caps; letter-spacing:.2em; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="12-typesetter",
    name="Typesetter",
    blurb="Terminal chrome, book body. Monospace nav, dates and metadata in green; the article itself is a comfortable serif. Dense, no card boxes.",
    css="""
:root { --bg:#111411; --ink:#d3d6cd; --muted:#7d8a7d; --green:#7dc87d; --bright:#a9e8a0; --rule:#242b24; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; background:var(--bg); color:var(--ink); line-height:1.65; font-size:1.02rem; }
.page { max-width:52rem; margin:0 auto; padding:2rem 1.5rem 3rem; }
.site-header { border-bottom:1px solid var(--rule); padding-bottom:.9rem; margin-bottom:1.75rem; }
.site-title { font-family:ui-monospace,Menlo,Consolas,monospace; font-weight:bold; font-size:1.1rem; color:var(--bright); text-decoration:none; }
.site-title::before { content:'$ '; color:var(--muted); }
.site-tag { font-family:ui-monospace,Menlo,Consolas,monospace; color:var(--muted); font-size:.78rem; margin-top:.2rem; }
.site-tag::before { content:'// '; }
.site-nav { margin-top:.8rem; display:flex; gap:1.4rem; font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.82rem; }
.site-nav a { color:var(--ink); text-decoration:none; }
.site-nav a::before { content:'./'; color:var(--muted); }
.site-nav a:hover { color:var(--bright); text-decoration:underline; }
.sidebar { display:none; }
.page-title { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.85rem; color:var(--green); font-weight:normal; margin-bottom:1rem; }
.page-title::before { content:'ls -t posts/'; color:var(--muted); }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.1rem; align-items:baseline; padding:.45rem 0; border-bottom:1px dotted var(--rule); }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.05rem; flex:1; }
.post-list a:hover { color:var(--bright); }
.date { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.75rem; color:var(--muted); flex-shrink:0; }
.post-title { font-size:1.65rem; line-height:1.3; margin-bottom:.4rem; }
.post-meta { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:.78rem; color:var(--muted); margin-bottom:2rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:1.05rem; color:var(--green); margin:2rem 0 .7rem; font-weight:normal; }
.content h2::before { content:'## '; color:var(--muted); }
p { margin-bottom:1.05rem; }
a { color:var(--green); }
blockquote { border-left:2px solid var(--rule); margin:1.4rem 0; padding:.2rem 1.2rem; color:#a8ad9f; font-style:italic; }
pre { background:#0c0f0c; border:1px solid var(--rule); padding:.9rem 1.1rem; overflow-x:auto; margin-bottom:1.4rem; font-size:.83rem; line-height:1.5; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
pre code { color:#c2cdbf; }
ul { margin:0 0 1.2rem; padding-left:1.4rem; }
.site-footer { margin-top:3rem; padding-top:.9rem; border-top:1px solid var(--rule); font-family:ui-monospace,Menlo,Consolas,monospace; color:var(--muted); font-size:.78rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="13-pressroom",
    name="Press Room Grid",
    blurb="Compact two-column index of every post as a bordered cell, like a wire service archive. Sidebar rail, zero wasted space.",
    css="""
:root { --bg:#f4f2ec; --paper:#fdfcf9; --ink:#1c1c1a; --muted:#77746a; --rule:#d8d4c8; --accent:#1a56b0; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:system-ui,-apple-system,'Segoe UI',sans-serif; background:var(--bg); color:var(--ink); line-height:1.5; font-size:.95rem; }
.page { max-width:66rem; margin:0 auto; padding:0 1.5rem 3rem; }
.site-header { display:flex; justify-content:space-between; align-items:flex-end; gap:1.5rem; flex-wrap:wrap; padding:1.5rem 0 .9rem; border-bottom:4px solid var(--ink); margin-bottom:1.25rem; }
.site-title { font-size:1.7rem; font-weight:800; letter-spacing:-.02em; color:var(--ink); text-decoration:none; }
.site-tag { color:var(--muted); font-size:.8rem; }
.site-nav { display:flex; gap:1.2rem; }
.site-nav a { color:var(--ink); text-decoration:none; font-size:.82rem; font-weight:600; text-transform:uppercase; letter-spacing:.06em; }
.site-nav a:hover { color:var(--accent); }
.layout { display:grid; grid-template-columns:1fr; gap:1.5rem; }
@media (min-width:900px) { .layout { grid-template-columns:1fr 14rem; } .sidebar { display:block; } }
.content { min-width:0; }
.sidebar { display:none; }
.side-card { border:1px solid var(--rule); background:var(--paper); padding:1rem 1.2rem; margin-bottom:1rem; }
.side-card h3 { font-size:.7rem; text-transform:uppercase; letter-spacing:.16em; color:var(--muted); margin-bottom:.5rem; }
.side-card p,.side-card li { font-size:.85rem; color:#44423a; }
.side-card ul { list-style:none; padding:0; }
.side-card li { margin:.3rem 0; }
.page-title { font-size:.75rem; text-transform:uppercase; letter-spacing:.22em; color:var(--muted); margin-bottom:.75rem; }
.post-list { list-style:none; padding:0; display:grid; grid-template-columns:1fr; gap:1px; background:var(--rule); border:1px solid var(--rule); }
@media (min-width:640px) { .post-list { grid-template-columns:1fr 1fr; } }
.post-list li { background:var(--paper); padding:.8rem 1rem; display:flex; flex-direction:column; gap:.15rem; }
.post-list li:hover { background:#f4f1e6; }
.post-list a { color:var(--ink); text-decoration:none; font-weight:600; font-size:.95rem; line-height:1.35; }
.post-list a:hover { color:var(--accent); }
.date { font-size:.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:.08em; font-variant-numeric:tabular-nums; }
.content { background:transparent; }
.post-title { font-size:1.8rem; line-height:1.25; letter-spacing:-.01em; margin-bottom:.4rem; }
.post-meta { color:var(--muted); font-size:.8rem; text-transform:uppercase; letter-spacing:.08em; margin-bottom:1.75rem; }
.post-meta .sep { margin:0 .5em; }
.post h2 { font-size:1.2rem; margin:2rem 0 .7rem; border-bottom:2px solid var(--ink); padding-bottom:.3rem; display:inline-block; }
p { margin-bottom:1rem; }
a { color:var(--accent); }
blockquote { border-left:3px solid var(--accent); margin:1.4rem 0; padding:.5rem 1.1rem; background:var(--paper); }
pre { background:#1c1c1a; color:#f0eee6; padding:1rem; overflow-x:auto; margin-bottom:1.4rem; font-size:.82rem; line-height:1.5; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
ul { margin:0 0 1.2rem; padding-left:1.3rem; }
.site-footer { margin-top:2.5rem; padding-top:.8rem; border-top:4px solid var(--ink); color:var(--muted); font-size:.78rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="14-typewriter",
    name="Typewriter Zine",
    blurb="Everything is Courier. Dashed borders, stamped headings, tight leading. A photocopied literary zine, but for code posts.",
    css="""
:root { --bg:#efe9da; --paper:#f7f3e8; --ink:#2b2822; --muted:#8a8272; --rule:#b9b09a; --stamp:#a03c28; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:'Courier New',Courier,monospace; background:var(--paper); color:var(--ink); line-height:1.55; font-size:.95rem; }
.page { max-width:48rem; margin:1.5rem auto; padding:1.5rem 2rem 2.5rem; background:var(--paper); border:2px dashed var(--rule); }
.site-header { border-bottom:2px solid var(--ink); padding-bottom:.75rem; margin-bottom:1.25rem; }
.site-title { font-size:1.5rem; font-weight:bold; color:var(--ink); text-decoration:none; text-transform:uppercase; letter-spacing:.06em; }
.site-tag { color:var(--muted); font-size:.8rem; text-transform:uppercase; letter-spacing:.1em; }
.site-nav { margin-top:.6rem; display:flex; gap:1.2rem; flex-wrap:wrap; }
.site-nav a { color:var(--ink); text-decoration:none; font-size:.82rem; text-transform:uppercase; }
.site-nav a:hover { background:var(--ink); color:var(--paper); }
.sidebar { display:none; }
.page-title { display:inline-block; border:2px solid var(--stamp); color:var(--stamp); padding:.15rem .8rem; font-size:.8rem; text-transform:uppercase; letter-spacing:.2em; transform:rotate(-1.5deg); margin-bottom:1.25rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1rem; align-items:baseline; padding:.4rem 0; border-bottom:1px dotted var(--rule); }
.post-list a { color:var(--ink); text-decoration:none; text-transform:uppercase; font-size:.85rem; letter-spacing:.03em; flex:1; }
.post-list a:hover { color:var(--stamp); }
.date { font-size:.78rem; color:var(--muted); flex-shrink:0; }
.post-title { font-size:1.4rem; text-transform:uppercase; letter-spacing:.04em; line-height:1.3; margin-bottom:.4rem; }
.post-meta { font-size:.8rem; color:var(--muted); margin-bottom:1.75rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1rem; text-transform:uppercase; letter-spacing:.12em; margin:1.9rem 0 .7rem; border-bottom:1px solid var(--ink); padding-bottom:.25rem; }
p { margin-bottom:1rem; }
a { color:var(--stamp); }
blockquote { border:1px dashed var(--rule); padding:.7rem 1rem; margin:1.3rem 0; color:#57503f; }
pre { background:var(--bg); border:1px solid var(--rule); padding:.9rem 1.1rem; overflow-x:auto; margin-bottom:1.3rem; font-size:.82rem; line-height:1.5; }
ul { margin:0 0 1.2rem; padding-left:1.4rem; }
.site-footer { margin-top:2.5rem; padding-top:.8rem; border-top:2px dashed var(--rule); color:var(--muted); font-size:.78rem; text-transform:uppercase; letter-spacing:.08em; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="15-wire",
    name="Wire Ledger",
    blurb="Market-dispatch density. A black ticker bar over a monospace ledger of date | title rows, alternating shading, nothing decorative.",
    css="""
:root { --bg:#f5f4ef; --paper:#fbfaf6; --ink:#191919; --muted:#7a7870; --rule:#ddd9cd; --amber:#ffb300; --up:#1a7f37; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:ui-monospace,Menlo,Consolas,'Courier New',monospace; background:var(--bg); color:var(--ink); line-height:1.5; font-size:.88rem; }
.page { max-width:60rem; margin:0 auto; padding:0 1.5rem 3rem; }
.site-header { background:var(--ink); margin:0 -1.5rem 0; padding:.8rem 1.5rem; display:flex; justify-content:space-between; align-items:center; gap:1.5rem; flex-wrap:wrap; }
.site-title { color:var(--amber); text-decoration:none; font-weight:bold; font-size:1rem; letter-spacing:.06em; }
.site-title::before { content:'\25A4 '; }
.site-tag { display:none; }
.site-nav { display:flex; gap:1.3rem; }
.site-nav a { color:#c9c7bd; text-decoration:none; font-size:.78rem; text-transform:uppercase; letter-spacing:.1em; }
.site-nav a:hover { color:var(--amber); }
.sidebar { display:none; }
.page-title { color:var(--muted); font-size:.72rem; text-transform:uppercase; letter-spacing:.25em; margin:1.5rem 0 .5rem; }
.post-list { list-style:none; padding:0; border-top:2px solid var(--ink); }
.post-list li { display:flex; gap:1.25rem; align-items:baseline; padding:.45rem .6rem; border-bottom:1px solid var(--rule); }
.post-list li:nth-child(even) { background:#eeece3; }
.post-list li:hover { background:#e6e2d2; }
.post-list a { color:var(--ink); text-decoration:none; flex:1; }
.post-list a:hover { text-decoration:underline; }
.date { color:var(--muted); font-size:.78rem; flex-shrink:0; }
.date::after { content:' \2192'; color:var(--up); }
.post-title { font-size:1.25rem; line-height:1.35; margin-bottom:.3rem; font-weight:bold; }
.post-meta { color:var(--muted); font-size:.75rem; margin-bottom:1.75rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:.95rem; text-transform:uppercase; letter-spacing:.12em; margin:1.9rem 0 .6rem; border-left:4px solid var(--amber); padding-left:.7rem; }
p { margin-bottom:.95rem; }
a { color:#0b5cad; }
blockquote { border-left:3px solid var(--rule); margin:1.3rem 0; padding:.4rem 1rem; color:#5c5a52; background:var(--paper); }
pre { background:var(--ink); color:#e8e6da; padding:1rem; overflow-x:auto; margin-bottom:1.3rem; font-size:.8rem; line-height:1.5; }
ul { margin:0 0 1.1rem; padding-left:1.4rem; }
.site-footer { margin-top:2.5rem; padding-top:.7rem; border-top:2px solid var(--ink); color:var(--muted); font-size:.75rem; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="16-classics",
    name="Classics Sleeve",
    blurb="Penguin-catalogue energy. Orange band, black serif titling, numbered spine entries. Books on a shelf, but they're blog posts.",
    css="""
:root { --bg:#fff; --paper:#fff; --ink:#111; --muted:#76716a; --rule:#e4e0d8; --orange:#f2600c; --cream:#f4f0e6; }
* { margin:0; box-sizing:border-box; }
html { background:var(--cream); }
body { font-family:Georgia,'Times New Roman',serif; background:var(--paper); color:var(--ink); line-height:1.6; font-size:1rem; }
.page { max-width:50rem; margin:2rem auto; background:var(--paper); border:1px solid var(--rule); box-shadow:0 10px 40px rgba(60,50,30,.12); }
.site-header { border-top:12px solid var(--orange); padding:1.6rem 2.25rem 1rem; border-bottom:1px solid var(--rule); }
.site-title { font-family:Helvetica,Arial,sans-serif; font-size:1.5rem; font-weight:800; text-transform:uppercase; letter-spacing:.04em; color:var(--ink); text-decoration:none; }
.site-tag { font-size:.85rem; color:var(--muted); font-style:italic; margin-top:.2rem; }
.site-nav { margin-top:.9rem; display:flex; gap:1.5rem; font-family:Helvetica,Arial,sans-serif; }
.site-nav a { color:var(--ink); text-decoration:none; font-size:.75rem; font-weight:700; text-transform:uppercase; letter-spacing:.12em; }
.site-nav a:hover { color:var(--orange); }
.sidebar { display:none; }
.page-title { font-family:Helvetica,Arial,sans-serif; font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:.25em; color:var(--muted); margin:1.75rem 2.25rem .25rem; }
.post-list { list-style:none; padding:0 2.25rem; counter-reset:spine; }
.post-list li { display:flex; gap:1.2rem; align-items:baseline; padding:.6rem 0; border-bottom:1px solid var(--rule); counter-increment:spine; }
.post-list li::before { content:counter(spine,decimal-leading-zero); font-family:ui-monospace,Menlo,monospace; font-size:.75rem; color:var(--orange); font-weight:bold; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.05rem; flex:1; }
.post-list a:hover { color:var(--orange); }
.date { font-family:ui-monospace,Menlo,monospace; font-size:.75rem; color:var(--muted); flex-shrink:0; }
.content { padding:0 2.25rem 2.5rem; }
.post-title { font-size:1.9rem; line-height:1.25; margin:2rem 0 .4rem; }
.post-meta { font-family:ui-monospace,Menlo,monospace; font-size:.78rem; color:var(--muted); margin-bottom:2rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-family:Helvetica,Arial,sans-serif; font-size:1.05rem; font-weight:800; text-transform:uppercase; letter-spacing:.06em; margin:2.1rem 0 .7rem; }
.content h2::after { content:''; display:block; width:3rem; border-top:4px solid var(--orange); margin-top:.35rem; }
p { margin-bottom:1.05rem; }
a { color:var(--orange); }
blockquote { margin:1.5rem 0; padding:.2rem 1.4rem; border-left:4px solid var(--orange); color:#4c4840; font-style:italic; }
pre { background:var(--cream); padding:1rem 1.2rem; overflow-x:auto; margin-bottom:1.4rem; font-size:.83rem; line-height:1.5; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
ul { margin:0 0 1.2rem; padding-left:1.4rem; }
.site-footer { border-top:1px solid var(--rule); padding:1rem 2.25rem; font-family:Helvetica,Arial,sans-serif; font-size:.72rem; text-transform:uppercase; letter-spacing:.12em; color:var(--muted); }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="17-salmon",
    name="Salmon Paper",
    blurb="FT-style pink newsprint. Dense serif columns, claret-blue links, sans-serif metadata, sidebar on wide screens. Built for long reading sessions.",
    css="""
:root { --bg:#f6e7d7; --paper:#fdf0e2; --ink:#33302a; --muted:#8c8272; --rule:#e3cfb8; --link:#9e2f06; --navy:#15488a; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; background:var(--paper); color:var(--ink); line-height:1.6; font-size:1rem; }
.page { max-width:62rem; margin:0 auto; background:var(--paper); box-shadow:0 0 0 1px var(--rule); }
.site-header { padding:1.4rem 2rem 0; }
.site-title { font-size:1.6rem; font-weight:bold; color:var(--ink); text-decoration:none; letter-spacing:-.01em; }
.site-title::after { content:' \00B7 '; color:var(--link); }
.site-tag { font-family:Helvetica,Arial,sans-serif; display:inline; font-size:.8rem; color:var(--muted); }
.site-nav { margin-top:.9rem; display:flex; gap:1.4rem; border-top:1px solid var(--ink); border-bottom:1px solid var(--rule); padding:.5rem 0; font-family:Helvetica,Arial,sans-serif; }
.site-nav a { color:var(--ink); text-decoration:none; font-size:.75rem; font-weight:600; text-transform:uppercase; letter-spacing:.08em; }
.site-nav a:hover { color:var(--link); }
.layout { display:grid; grid-template-columns:1fr; }
@media (min-width:880px) { .layout { grid-template-columns:1fr 15rem; } .sidebar { display:block; } }
.content { padding:1.75rem 2rem 2.5rem; min-width:0; }
.sidebar { display:none; padding:1.75rem 1.5rem 2.5rem; background:var(--bg); border-left:1px solid var(--rule); }
.side-card { margin-bottom:1.75rem; }
.side-card h3 { font-family:Helvetica,Arial,sans-serif; font-size:.7rem; font-weight:700; text-transform:uppercase; letter-spacing:.16em; color:var(--link); margin-bottom:.5rem; }
.side-card p,.side-card li { font-size:.87rem; }
.side-card ul { list-style:none; padding:0; }
.side-card li { margin:.3rem 0; }
.page-title { font-family:Helvetica,Arial,sans-serif; font-size:.72rem; font-weight:700; text-transform:uppercase; letter-spacing:.2em; color:var(--muted); margin-bottom:.9rem; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.2rem; align-items:baseline; padding:.5rem 0; border-bottom:1px solid var(--rule); }
.post-list li:last-child { border-bottom:none; }
.post-list a { color:var(--ink); text-decoration:none; font-size:1.02rem; flex:1; }
.post-list a:hover { color:var(--link); text-decoration:underline; }
.date { font-family:Helvetica,Arial,sans-serif; font-size:.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:.06em; flex-shrink:0; }
.post-title { font-size:1.75rem; line-height:1.3; margin-bottom:.4rem; }
.post-meta { font-family:Helvetica,Arial,sans-serif; font-size:.75rem; color:var(--muted); text-transform:uppercase; letter-spacing:.08em; margin-bottom:1.9rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.25rem; margin:2rem 0 .7rem; }
.content h2::first-letter { color:var(--link); }
p { margin-bottom:1rem; }
a { color:var(--link); }
blockquote { margin:1.4rem 0; padding:.6rem 1.2rem; background:var(--bg); border-left:3px solid var(--navy); font-style:italic; }
pre { background:#2b2620; color:#f3ead9; padding:1rem 1.2rem; overflow-x:auto; margin-bottom:1.4rem; font-size:.83rem; line-height:1.5; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
ul { margin:0 0 1.2rem; padding-left:1.4rem; }
.site-footer { border-top:1px solid var(--ink); margin:0 2rem; padding:.9rem 0 1.2rem; font-family:Helvetica,Arial,sans-serif; font-size:.75rem; color:var(--muted); }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="18-manual",
    name="Service Manual",
    blurb="Technical documentation aesthetic. Two-column numbered entries, hairline rules, tiny type. Your archive reads like a parts catalogue.",
    css="""
:root { --bg:#fcfcfa; --ink:#22252a; --muted:#82868e; --rule:#e2e2dc; --accent:#0b62c4; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Helvetica,Arial,sans-serif; background:var(--bg); color:var(--ink); line-height:1.5; font-size:.9rem; }
.page { max-width:64rem; margin:0 auto; padding:1.75rem 2rem 3rem; }
.site-header { display:flex; justify-content:space-between; align-items:baseline; gap:1.5rem; flex-wrap:wrap; border-bottom:2px solid var(--ink); padding-bottom:.6rem; margin-bottom:1.5rem; }
.site-title { font-size:1.15rem; font-weight:700; color:var(--ink); text-decoration:none; text-transform:uppercase; letter-spacing:.08em; }
.site-tag { display:none; }
.site-nav { display:flex; gap:1.3rem; }
.site-nav a { color:var(--muted); text-decoration:none; font-size:.72rem; text-transform:uppercase; letter-spacing:.14em; }
.site-nav a:hover { color:var(--accent); }
.sidebar { display:none; }
.page-title { font-size:.68rem; text-transform:uppercase; letter-spacing:.3em; color:var(--muted); margin-bottom:.8rem; }
.post-list { list-style:none; padding:0; column-count:1; column-gap:2.5rem; }
@media (min-width:700px) { .post-list { column-count:2; } }
.post-list li { break-inside:avoid; display:flex; gap:.9rem; align-items:baseline; padding:.4rem 0; border-bottom:1px solid var(--rule); }
.post-list li::before { content:'\00A7 ' counter(item,decimal-leading-zero); counter-increment:item; font-size:.72rem; color:var(--accent); font-weight:700; flex-shrink:0; }
.post-list { counter-reset:item; }
.post-list a { color:var(--ink); text-decoration:none; font-size:.88rem; flex:1; }
.post-list a:hover { color:var(--accent); }
.date { font-size:.7rem; color:var(--muted); flex-shrink:0; font-variant-numeric:tabular-nums; }
.content { max-width:42rem; }
.post-title { font-size:1.5rem; line-height:1.3; margin-bottom:.35rem; }
.post-meta { font-size:.75rem; color:var(--muted); text-transform:uppercase; letter-spacing:.1em; margin-bottom:1.9rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:.8rem; text-transform:uppercase; letter-spacing:.18em; margin:2.1rem 0 .7rem; color:var(--accent); }
p { margin-bottom:.95rem; }
a { color:var(--accent); }
blockquote { border-left:2px solid var(--rule); margin:1.3rem 0; padding:.3rem 1.1rem; color:#565a61; }
pre { background:#f1f1ec; border:1px solid var(--rule); padding:.9rem 1.1rem; overflow-x:auto; margin-bottom:1.3rem; font-size:.8rem; line-height:1.5; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
ul { margin:0 0 1.1rem; padding-left:1.3rem; }
.site-footer { margin-top:3rem; padding-top:.7rem; border-top:2px solid var(--ink); font-size:.72rem; text-transform:uppercase; letter-spacing:.12em; color:var(--muted); }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="19-notebook",
    name="Ruled Notebook",
    blurb="The site as a page torn from a lab notebook: faint blue rules, red margin line, ink-blue headings. Dense serif text riding the lines.",
    css="""
:root { --bg:#fbfaf4; --ink:#2a2e3a; --muted:#8d8fa0; --rule:#dfe3f2; --margin:#e4a0a0; --inkblue:#1f3a8a; }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:Georgia,'Times New Roman',serif; color:var(--ink); line-height:32px; font-size:1.02rem;
  background-color:var(--bg);
  background-image:linear-gradient(90deg,transparent 3.4rem,var(--margin) 3.4rem,var(--margin) calc(3.4rem + 1px),transparent calc(3.4rem + 1px)),repeating-linear-gradient(to bottom,transparent 0,transparent 31px,var(--rule) 31px,var(--rule) 32px); }
.page { max-width:46rem; margin:0 auto; padding:2.5rem 1.5rem 3rem 4.2rem; }
.site-header { margin-bottom:2rem; }
.site-title { font-size:1.5rem; color:var(--inkblue); text-decoration:none; font-style:italic; }
.site-tag { color:var(--muted); font-size:.88rem; font-style:italic; }
.site-nav { margin-top:.4rem; display:flex; gap:1.4rem; font-size:.85rem; }
.site-nav a { color:var(--inkblue); text-decoration:none; border-bottom:1px dotted #9aa6cf; }
.site-nav a:hover { border-bottom-style:solid; }
.sidebar { display:none; }
.page-title { display:none; }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1rem; align-items:baseline; height:32px; overflow:hidden; }
.post-list a { color:var(--ink); text-decoration:none; flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.post-list a:hover { color:var(--inkblue); text-decoration:underline; }
.date { font-size:.78rem; color:var(--muted); flex-shrink:0; font-style:italic; }
.post-title { font-size:1.7rem; line-height:1.35; color:var(--inkblue); margin-bottom:.3rem; font-style:italic; }
.post-meta { font-size:.8rem; color:var(--muted); font-style:italic; margin-bottom:1.5rem; line-height:24px; }
.post-meta .sep { margin:0 .5em; }
.content h2 { font-size:1.15rem; color:var(--inkblue); margin:1.6rem 0 .4rem; line-height:32px; }
p { margin-bottom:0; line-height:32px; }
.content p + p { text-indent:1.5em; }
a { color:var(--inkblue); }
blockquote { margin:0 0 0 1.2rem; padding-left:1rem; border-left:2px solid #b9c2e4; color:#4c5165; font-style:italic; }
pre { background:#f2f1ea; border:1px solid var(--rule); padding:.7rem 1rem; overflow-x:auto; margin:.6rem 0 1rem; font-size:.8rem; line-height:1.45; }
pre,code { font-family:ui-monospace,Menlo,Consolas,monospace; }
ul { margin:0 0 .5rem; padding-left:1.4rem; }
li { line-height:32px; }
.site-footer { margin-top:2.5rem; color:var(--muted); font-size:.82rem; font-style:italic; line-height:32px; }
.site-footer a { color:var(--muted); }
"""))

DESIGNS.append(dict(
    slug="20-crt",
    name="CRT Amber",
    blurb="Amber-phosphor terminal with scanlines and glow. The terminal idea, but warm — like a 1980s admin console that never got decommissioned.",
    css="""
:root { --bg:#160d02; --amber:#ffb347; --bright:#ffd28a; --dim:#8a6a3a; --rule:#3a2a12; --glow:0 0 8px rgba(255,179,71,.45); }
* { margin:0; box-sizing:border-box; }
html { background:var(--bg); }
body { font-family:ui-monospace,Menlo,Consolas,'Courier New',monospace; background:var(--bg); color:var(--amber); line-height:1.6; font-size:.92rem; text-shadow:var(--glow); }
body::after { content:''; position:fixed; inset:0; pointer-events:none; background:repeating-linear-gradient(to bottom,rgba(0,0,0,.22) 0,rgba(0,0,0,.22) 1px,transparent 1px,transparent 3px); }
.page { max-width:52rem; margin:0 auto; padding:2rem 1.5rem 3rem; }
.site-header { border:1px solid var(--rule); padding:1rem 1.3rem; margin-bottom:2rem; }
.site-title { color:var(--bright); text-decoration:none; font-weight:bold; font-size:1.15rem; }
.site-title::before { content:'AMBER-1> '; color:var(--dim); }
.site-title:hover { text-decoration:underline; }
.site-tag { color:var(--dim); font-size:.8rem; margin-top:.25rem; }
.site-nav { margin-top:.85rem; display:flex; gap:1.5rem; flex-wrap:wrap; }
.site-nav a { color:var(--amber); text-decoration:none; }
.site-nav a:hover { color:var(--bright); background:rgba(255,179,71,.12); }
.sidebar { display:none; }
.page-title { color:var(--bright); font-size:.95rem; margin-bottom:1.1rem; }
.page-title::before { content:'DIR POSTS '; color:var(--dim); }
.post-list { list-style:none; padding:0; }
.post-list li { display:flex; gap:1.1rem; align-items:baseline; padding:.4rem 0; border-bottom:1px solid var(--rule); }
.post-list a { color:var(--amber); text-decoration:none; flex:1; }
.post-list a:hover { color:var(--bright); text-decoration:underline; }
.date { color:var(--dim); font-size:.78rem; flex-shrink:0; }
.post-title { color:var(--bright); font-size:1.3rem; margin-bottom:.35rem; }
.post-meta { color:var(--dim); font-size:.8rem; margin-bottom:2rem; }
.post-meta .sep { margin:0 .5em; }
.content h2 { color:var(--bright); font-size:1rem; margin:2rem 0 .7rem; }
.content h2::before { content:'== '; color:var(--dim); }
p { margin-bottom:1.05rem; }
a { color:var(--bright); }
blockquote { border-left:2px solid var(--dim); margin:1.4rem 0; padding:.2rem 1.2rem; color:#d19a4e; font-style:italic; }
pre { background:#0f0900; border:1px solid var(--rule); padding:1rem; overflow-x:auto; margin-bottom:1.4rem; font-size:.83rem; line-height:1.5; text-shadow:none; }
pre code { color:#e8b877; }
ul { margin:0 0 1.2rem; padding-left:1.5rem; }
.site-footer { margin-top:3rem; padding-top:.9rem; border-top:1px solid var(--rule); color:var(--dim); font-size:.8rem; text-shadow:none; }
.site-footer a { color:var(--dim); }
"""))

# ------------------------------------------------------------------ gallery --

GALLERY = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>boyter.org &mdash; design mockups</title>
<style>
* { margin:0; box-sizing:border-box; }
body { font-family:system-ui,-apple-system,'Segoe UI',sans-serif; background:#14161c; color:#e6e8ee; line-height:1.55; padding:3rem 1.5rem 5rem; }
.wrap { max-width:60rem; margin:0 auto; }
h1 { font-size:1.8rem; margin-bottom:.4rem; }
.sub { color:#8a90a0; margin-bottom:2.5rem; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(17rem,1fr)); gap:1.25rem; }
.card { background:#1d2029; border:1px solid #2b2f3c; border-radius:12px; padding:1.4rem; }
.num { font-size:.75rem; letter-spacing:.15em; color:#5c6374; }
.card h2 { font-size:1.15rem; margin:.25rem 0 .5rem; }
.card p { font-size:.88rem; color:#a6acbd; margin-bottom:1.1rem; min-height:5.4em; }
.links { display:flex; gap:.6rem; }
.links a { flex:1; text-align:center; text-decoration:none; font-size:.85rem; font-weight:600; padding:.5rem .8rem; border-radius:8px; background:#2b3040; color:#cdd3e0; }
.links a:hover { background:#39415a; }
.links a.home { background:#3b4a86; color:#fff; }
.links a.home:hover { background:#4a5ca6; }
</style>
</head>
<body>
<div class="wrap">
  <h1>boyter.org &mdash; design options</h1>
  <p class="sub">Options 01&ndash;10 are round one; 11&ndash;20 iterate on feedback (denser, more editorial). Each has a home page and an article page, built with real content. Nothing here touches the live theme.</p>
  <div class="grid">
{CARDS}
  </div>
</div>
</body>
</html>
"""

CARD = """    <div class="card">
      <div class="num">OPTION {NUM:02d}</div>
      <h2>{NAME}</h2>
      <p>{BLURB}</p>
      <div class="links">
        <a class="home" href="{SLUG}/index.html">Home</a>
        <a href="{SLUG}/post.html">Article</a>
      </div>
    </div>"""


def render(design, num, page):
    if page == "index":
        content, title = home_content(), f"boyter.org mockup {num:02d} ({design['name']}) &mdash; Home"
    else:
        content, title = POST_ARTICLE, f"boyter.org mockup {num:02d} ({design['name']}) &mdash; Article"
    html = SKELETON.replace("{TITLE}", title)
    for key, val in [("{NAME}", design["name"]), ("{NUM}", str(num)), ("{BLURB}", design["blurb"]),
                     ("{CSS}", design["css"]), ("{CONTENT}", content)]:
        html = html.replace(key, val)
    return html


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    cards = []
    for i, d in enumerate(DESIGNS, start=1):
        ddir = os.path.join(here, d["slug"])
        os.makedirs(ddir, exist_ok=True)
        with open(os.path.join(ddir, "index.html"), "w") as f:
            f.write(render(d, i, "index"))
        with open(os.path.join(ddir, "post.html"), "w") as f:
            f.write(render(d, i, "post"))
        cards.append(CARD.format(NUM=i, SLUG=d["slug"], NAME=d["name"], BLURB=d["blurb"]))
        print(f"  {i:02d}. {d['slug']}/")
    gallery = GALLERY.replace("{CARDS}", "\n".join(cards))
    with open(os.path.join(here, "index.html"), "w") as f:
        f.write(gallery)
    print("wrote mockups/index.html")


if __name__ == "__main__":
    main()