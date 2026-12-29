"""Bounded public GitHub snapshots. No extraction, checkout, or local credentials."""

from io import BytesIO
from pathlib import PurePosixPath
import re
import zipfile
from urllib.parse import urlparse

SUPPORTED = set(
    "py js jsx ts tsx java go rs rb php cs c cpp h md sql swift kt vue mjs".split()
)
SKIP = set("node_modules dist build vendor coverage venv __pycache__".split())


def normalize_repo_url(url):
    parsed = urlparse(url.strip())
    parts = parsed.path.strip("/").split("/")
    if (
        parsed.scheme != "https"
        or parsed.netloc.lower() not in ("github.com", "www.github.com")
        or len(parts) != 2
    ):
        raise ValueError()
    owner, name = parts
    name = name.removesuffix(".git")
    if (
        not re.fullmatch(r"[\w-]+", owner, re.ASCII)
        or not re.fullmatch(r"[\w.-]+", name, re.ASCII)
        or not name.strip(".")
    ):
        raise ValueError()
    return f"https://github.com/{owner}/{name}"


async def revision(client, url):
    response = await client.get(
        "https://api.github.com/repos/" + url.split("github.com/")[1] + "/commits/HEAD"
    )
    response.raise_for_status()
    sha = response.json()["sha"]
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError()
    return sha


async def download(client, url, sha):
    archive = BytesIO()
    async with client.stream(
        "GET",
        "https://codeload.github.com/" + url.split("github.com/")[1] + "/zip/" + sha,
    ) as response:
        response.raise_for_status()
        async for block in response.aiter_bytes(65536):
            if archive.tell() + len(block) > 24 * 1024 * 1024:
                raise ValueError()
            archive.write(block)
    return archive


def files_in(archive):
    total = 0
    files = []
    partial = False
    with zipfile.ZipFile(archive) as z:
        if len(z.filelist) > 30000:
            raise ValueError()
        for entry in z.filelist:
            path = PurePosixPath(entry.filename)
            if (
                entry.is_dir()
                or len(path.parts) < 2
                or path.suffix[1:].lower() not in SUPPORTED
            ):
                continue
            if any(part.startswith(".") or part in SKIP for part in path.parts):
                continue
            if (entry.external_attr >> 16) & 0o170000 == 0o120000:
                continue
            if entry.file_size > 128000 or len(entry.filename) > 500:
                partial = True
                continue
            if total + entry.file_size > 2_000_000 or len(files) >= 400:
                partial = True
                break
            total += entry.file_size
            try:
                text = z.read(entry).decode()
            except UnicodeDecodeError:
                continue
            if text.strip() and "\0" not in text:
                files.append(("/".join(path.parts[1:]), text))
    if not files:
        raise ValueError()
    return files, partial
