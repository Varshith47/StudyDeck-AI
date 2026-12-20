"""Adapters for public YouTube metadata and captions. Only canonical URLs leave this process."""

import html
import re
from urllib.parse import parse_qs, urlparse

import requests
from youtube_transcript_api import YouTubeTranscriptApi
from yt_dlp import YoutubeDL


class Problem(ValueError):
    pass


def youtube(url, playlist=False):
    parsed = urlparse(url.strip())
    host = parsed.hostname
    if parsed.scheme not in ("https", "http") or host not in {
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
    }:
        raise Problem("Enter a YouTube or youtu.be link including https://.")
    q = parse_qs(parsed.query)
    if playlist:
        pid = q.get("list", [""])[0]
        if re.fullmatch(r"[\w-]{10,100}", pid, re.ASCII):
            return pid
        raise Problem("Use a public playlist URL with a list parameter.")
    parts = parsed.path.strip("/").split("/")
    vid = q.get("v", [""])[0]
    if host == "youtu.be":
        vid = parts[0]
    elif parts[0] in ("shorts", "live", "embed") and len(parts) > 1:
        vid = parts[1]
    if not re.fullmatch(r"[\w-]{11}", vid, re.ASCII):
        raise Problem("Use the Playlist tab for a playlist, or paste a direct video link.")
    return vid


def video_url(vid):
    return "https://www.youtube.com/watch?v=" + vid if vid else ""


def playlist_items(url):
    pid = youtube(url, True)
    options = dict(
        extract_flat="in_playlist",
        skip_download=True,
        quiet=True,
        no_warnings=True,
        socket_timeout=15,
        retries=1,
        extractor_retries=1,
        playlistend=201,
        ignoreerrors=True,
        noplaylist=False,
        cachedir=False,
    )
    try:
        with YoutubeDL(options) as client:
            info = client.extract_info(
                "https://www.youtube.com/playlist?list=" + pid, download=False
            )
            entries = list(info.get("entries", []))
            rows, seen = [], set()
            for item in entries[:200]:
                vid = (item or {}).get("id", "")
                if re.fullmatch("[A-Za-z0-9_-]{11}", vid) and vid not in seen:
                    rows.append(dict(title=(item.get("title") or vid)[:120], url=video_url(vid)))
                    seen.add(vid)
            if rows:
                return dict(
                    items=rows,
                    limited=len(entries) > 200,
                    skipped=min(len(entries), 200) - len(rows),
                )
    except Exception:
        pass
    raise Problem(
        "Could not read this playlist. Check public access or paste individual video links."
    )


class TimeoutSession(requests.Session):
    def request(self, *args, **kwargs):
        kwargs["timeout"] = (6, 20)
        return super().request(*args, **kwargs)


def captions(vid, prefer):
    try:
        with TimeoutSession() as session:
            tracks = list(YouTubeTranscriptApi(http_client=session).list(vid))
            tracks.sort(
                key=lambda t: (
                    prefer != "auto" and t.language_code.split("-")[0] != prefer,
                    t.is_generated,
                )
            )
            for track in tracks[:3]:
                try:
                    lines = [
                        f"[{int(c.start) // 60}:{int(c.start) % 60:02}] {c.text.replace(chr(10), ' ')}"
                        for c in track.fetch()
                        if c.text.strip()
                    ]
                    if lines:
                        return "\n".join(lines)
                except Exception:
                    continue
    except Exception:
        pass
    raise Problem(
        "Captions are unavailable or blocked. Paste the transcript for this video, upload subtitles, or retry later."
    )


def video_title(vid):
    try:
        resp = requests.get(
            "https://www.youtube.com/oembed",
            params={"url": video_url(vid), "format": "json"},
            timeout=5,
        )
        return resp.json()["title"][:120]
    except Exception:
        return "Lecture " + vid


TIME = re.compile(r"^\[?((?:\d+:)?\d+:[0-5]\d)(?:[.,]\d+)?\]?(?:\s+|$)")


def parse(raw):
    """Turn text, SRT, copied YouTube cues and WebVTT into timestamped sentences."""
    out, pending, skip, prev = [], None, False, ""
    for rawline in raw.replace("\ufeff", "").splitlines():
        line = rawline.strip()
        if not line:
            skip = False
            continue
        if line.startswith(("NOTE ", "STYLE", "REGION")):
            skip = True
        if (
            skip
            or line.startswith(("WEBVTT", "Kind:", "Language:"))
            or (line.isdigit() and "-->" in raw)
        ):
            continue
        t = TIME.match(line)
        if t:
            pending = sum(int(s) * 60**i for i, s in enumerate(reversed(t[1].split(":"))))
            line = line[t.end() :]
            if "-->" in line:
                continue
        line = html.unescape(
            re.sub(r"<(?:/?(?:c|i|b|u|v|lang|ruby|rt)(?:[. ][^>]*)?|\d+:[^>]+)>", "", line)
        ).strip()
        if not line or line == prev or line.lower() in ("[music]", "[applause]"):
            continue
        prev = line
        for s in re.split(r"(?<=[.!?।。！？])\s+", line):
            if out and len(out[-1][1]) < 155 and not re.search(r"[.!?।。！？]$", out[-1][1]):
                out[-1][1] += " " + s
            else:
                out.append([pending, s])
    return out
