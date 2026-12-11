"""Verify and warm the three on-demand local official streams without saving video.

Run with the local Vite demo running:
    python3 tests/check_official_media.py --port 5816
The comparison hashes are for the verified, losslessly repackaged H.264 tracks.
"""
import argparse
import hashlib
import http.client
import time

CLIPS = {
    "fixture": (29430189, "2fb2096f4feb90577962c78e28491029c0b4cf6fa4b450b3d4cbb87719545915"),
    "gauging": (24343473, "0fd84799ed2488ec0a8fcb29a8b2a75730a064dd1684ed15c5869c344d092924"),
    "racks": (26352260, "a51aa1491296546352f24c89bfc621a8962e8967724089a310d563814a3bf793"),
}


def request(port, method, path, headers=None):
    connection = http.client.HTTPConnection("localhost", port, timeout=120)
    connection.request(method, path, headers=headers or {})
    return connection, connection.getresponse()


def check(port, name, size, expected_hash):
    start = time.monotonic()
    path = f"/__dalin_media/tower-frame-{name}.mp4"
    connection, reply = request(port, "HEAD", path)
    assert reply.status == 200 and reply.getheader("Content-Type") == "video/mp4"
    assert int(reply.getheader("Content-Length")) == size
    assert reply.getheader("Cache-Control") == "no-store"
    connection.close()

    connection, reply = request(port, "GET", path)
    assert reply.status == 200
    digest = hashlib.sha256()
    total = 0
    while data := reply.read(1024 * 1024):
        digest.update(data)
        total += len(data)
    connection.close()
    if total != size or digest.hexdigest() != expected_hash:
        raise ValueError(f"{name}: the stream does not match the verified publisher frames")

    # Media players commonly seek with a suffix; no source fetch is needed now.
    connection, reply = request(port, "GET", path, {"Range": "bytes=-256"})
    assert reply.status == 206 and len(reply.read()) == 256
    assert reply.getheader("Content-Range") == f"bytes {size-256}-{size-1}/{size}"
    connection.close()
    print(f"{name}: {size:,} bytes, SHA-256 and Range verified in {time.monotonic()-start:.2f}s", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5816)
    args = parser.parse_args()
    for clip, (length, checksum) in CLIPS.items():
        check(args.port, clip, length, checksum)
