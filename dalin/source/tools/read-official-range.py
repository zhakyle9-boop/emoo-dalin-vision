"""Read one validated range using the local workstation's normal HTTPS settings."""
import json
import os
import ssl
import sys
import urllib.request
from pathlib import Path


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def main():
    index = json.loads(Path(__file__).with_name("official-media-index.json").read_text())
    clip = index["clips"][sys.argv[1]]
    first, last = map(int, sys.argv[2:4])
    samples = clip["samples"]
    if not (samples[0][0] <= first <= last < sum(samples[-1]) and last - first < 3 * 1024 * 1024):
        raise ValueError("Range outside verified clip")
    request = urllib.request.Request(index["source"], headers={
        "Range": f"bytes={first}-{last}", "If-Match": index["etag"], "Accept-Encoding": "identity",
    })
    tls = ssl.create_default_context()
    # Some macOS Python builds omit the default CA file. Use the operating
    # system's trusted CA bundle in that case. Explicit SSL settings prevail.
    if (sys.platform == "darwin" and not os.environ.get("SSL_CERT_FILE") and
            not os.environ.get("SSL_CERT_DIR") and not ssl.get_default_verify_paths().cafile):
        system_bundle = Path("/etc/ssl/cert.pem")
        if system_bundle.is_file():
            tls.load_verify_locations(cafile=str(system_bundle))
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=tls))
    with opener.open(request, timeout=25) as reply:
        expected = f'bytes {first}-{last}/{index["size"]}'
        size = last - first + 1
        if (reply.status != 206 or reply.headers["Content-Range"] != expected or
                reply.headers["ETag"] != index["etag"] or int(reply.headers["Content-Length"]) != size):
            raise RuntimeError("Publisher source changed or range is unavailable")
        payload = reply.read(size + 1)
        if len(payload) != size:
            raise OSError("Incomplete publisher response")
        sys.stdout.buffer.write(payload)


if __name__ == "__main__":
    main()
