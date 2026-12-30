#!/usr/bin/env python3
"""Builds the blog from blog/posts.json. Run from the repo root: python3 tools/build_blog.py

Writes blog/index.html, blog/<slug>/index.html, the newest 3 posts on the home page
(between the BLOG markers in index.html) and sitemap.xml.

A post's "body" is a list of: "a paragraph", {"h": "Heading"}, {"list": ["item", "item"]},
{"img": "/photos/x.webp", "alt": "...", "caption": "optional", "w": 1000, "h": 750}.
"""
import datetime, html, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = "https://lonely-beach.org"
IG = "lonely_beach_ecoresort"
e = lambda t: html.escape(t, quote=True)
posts = sorted(json.loads((ROOT / "blog/posts.json").read_text("utf-8")), key=lambda p: p["date"], reverse=True)

def nice(d):
    d = datetime.date.fromisoformat(d)
    return f"{d.day} {d:%B %Y}"

def pos(c):          # optional "pos": which part of the cover to keep on the wide card
    return f' style="object-position:{e(c["pos"])}"' if c.get("pos") else ""

def card(p, base):
    c = p["cover"]
    return (f'<a class="post" href="{base}{p["slug"]}/"><img loading="lazy" src="{e(c["src"])}" width="{c["w"]}" height="{c["h"]}" alt="{e(c["alt"])}"{pos(c)}>'
            f'<div><time datetime="{p["date"]}">{nice(p["date"])}</time><h3>{e(p["title"])}</h3><p>{e(p["summary"])}</p><span>Read the story →</span></div></a>')

INSTA = f'''<div class="igfeed">
    <h3>Latest on Instagram</h3>
    <p>Our newest posts from <span class="notranslate" translate="no">@{IG}</span>.</p>
    <div class="igbox"><iframe loading="lazy" src="https://www.instagram.com/{IG}/embed/" title="Latest Instagram posts from Lonely Beach"></iframe></div>
    <div class="btns"><a class="btn dark" href="https://www.instagram.com/{IG}/" target="_blank" rel="noopener">📸 Follow us on Instagram</a></div>
  </div>'''

def page(title, desc, path, body, image, ld=None):
    ldtag = f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace("</", "<" + chr(92) + "/")}</script>\n' if ld else ""
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}{path}">
<meta property="og:type" content="{'article' if ld else 'website'}">
<meta property="og:site_name" content="Lonely Beach">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}{image}">
<meta name="twitter:card" content="summary_large_image">
{ldtag}<meta name="theme-color" content="#0b3c49">
<link rel="stylesheet" href="/blog/blog.css">
<link rel="stylesheet" href="/blog/cards.css">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Fraunces:opsz,wght@9..144,600;9..144,800&display=swap" rel="stylesheet">
</head>
<body>
<nav aria-label="Site"><div class="wrap">
  <button type="button" id="langBtn" class="langbtn notranslate" translate="no" aria-haspopup="dialog" aria-controls="langPanel" aria-label="Choose language"><img id="langFlag" src="/flags/gb.svg" width="24" height="18" alt=""><span id="langCode">EN</span><span aria-hidden="true">▾</span></button>
  <a href="/">Lonely Beach</a><a href="/#find">Getting here</a><a href="/#resort">Resort</a><a href="/blog/">Blog</a>
</div></nav>
<div id="langPanel" class="langpanel notranslate" translate="no" role="dialog" aria-modal="true" aria-label="Choose language" hidden>
  <div class="langbox">
    <div class="langhead"><b>Language</b><button type="button" id="langClose" aria-label="Close">✕</button></div>
    <div id="langList" class="langlist"></div>
    <p class="langnote">Other languages are translated automatically by Google.</p>
  </div>
</div>
<div id="gt_el" hidden></div>
<main id="main" class="wrap">
{body}
</main>
<footer><div class="wrap"><b>Lonely Beach</b> · Est. 2008<br>Koh Rong Island, Cambodia<br><a href="/">Back to the main page</a></div></footer>
<script src="/lang.js"></script>
</body>
</html>
'''

def block(b):
    if isinstance(b, str): return f"<p>{e(b)}</p>"
    if "list" in b: return "<ul>" + "".join(f"<li>{e(x)}</li>" for x in b["list"]) + "</ul>"
    if "img" in b:
        cap = f'<figcaption>{e(b["caption"])}</figcaption>' if b.get("caption") else ""
        return f'<figure><img loading="lazy" src="{e(b["img"])}" width="{b["w"]}" height="{b["h"]}" alt="{e(b["alt"])}">{cap}</figure>'
    return f'<h2>{e(b["h"])}</h2>'

for p in posts:
    path = f'/blog/{p["slug"]}/'
    c = p["cover"]
    ld = {"@context": "https://schema.org", "@type": "BlogPosting", "headline": p["title"], "description": p["summary"],
          "datePublished": p["date"], "image": [SITE + c["src"]], "url": SITE + path,
          "publisher": {"@type": "Organization", "name": "Lonely Beach", "url": SITE + "/"}}
    body = f'''<article>
  <p class="back"><a href="/blog/">← All stories</a></p>
  <time datetime="{p["date"]}">{nice(p["date"])}</time>
  <h1>{e(p["title"])}</h1>
  <figure><img src="{e(c["src"])}" width="{c["w"]}" height="{c["h"]}" fetchpriority="high" alt="{e(c["alt"])}"></figure>
  ''' + "\n  ".join(block(b) for b in p["body"]) + f'''
  <div class="btns"><a class="btn coral" href="/#find">📍 How to get here</a><a class="btn dark" href="https://www.instagram.com/{IG}/" target="_blank" rel="noopener">📸 Follow us on Instagram</a></div>
</article>'''
    d = ROOT / "blog" / p["slug"]; d.mkdir(exist_ok=True)
    (d / "index.html").write_text(page(p["title"] + " · Lonely Beach, Koh Rong", p["summary"], path, body, c["src"], ld), "utf-8")

listing = '<h1>Beach blog</h1>\n<p class="lede">News and stories from Lonely Beach, Koh Rong.</p>\n<div class="posts">\n' + "\n".join(card(p, "/blog/") for p in posts) + "\n</div>\n" + INSTA
(ROOT / "blog/index.html").write_text(page("Beach blog · Lonely Beach, Koh Rong", "News and stories from Lonely Beach on Koh Rong, Cambodia.", "/blog/", listing, "/og.jpg"), "utf-8")

home = (ROOT / "index.html").read_text("utf-8")
inner = '<div class="posts">\n  ' + "\n  ".join(card(p, "blog/") for p in posts[:3]) + '\n  </div>\n  <div class="btns" style="margin-top:14px"><a class="btn line" href="blog/">All stories</a></div>\n  ' + INSTA
home, n = re.subn(r"<!-- BLOG:START -->.*?<!-- BLOG:END -->", lambda m: f"<!-- BLOG:START -->\n  {inner}\n  <!-- BLOG:END -->", home, flags=re.S)
assert n == 1, "BLOG markers missing in index.html"
(ROOT / "index.html").write_text(home, "utf-8")

newest = posts[0]["date"]
urls = [("/", newest), ("/map/", "2026-12-28"), ("/blog/", newest)] + [(f'/blog/{p["slug"]}/', p["date"]) for p in posts]
(ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    "".join(f"  <url>\n    <loc>{SITE}{u}</loc>\n    <lastmod>{d}</lastmod>\n  </url>\n" for u, d in urls) + "</urlset>\n", "utf-8")
print("built", len(posts), "post(s)")
