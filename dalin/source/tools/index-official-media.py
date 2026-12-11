"""Build metadata-only fast-start MP4 indices from the identified publisher source.

Usage: python3 index-official-media.py /path/to/original.mp4
ffmpeg stream-copies each excerpt into temporary data that disappear when this exits.
The checked-in index contains byte addresses and MP4 headers, never picture samples.
"""
import argparse
import base64
import json
import struct
import subprocess
import tempfile
from pathlib import Path

SOURCE = "https://www.motorcycle-frames.com/cn/Tpl/en-us/Static/images/video.mp4"
ETAG = '"652cc63c-e36f5f7"'
SIZE = 238482935
CLIPS = {"tower-frame-fixture": 81, "tower-frame-gauging": 96, "tower-frame-racks": 121}


def probe(file):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-fflags", "+noparse+nofillin", "-select_streams", "v:0",
        "-show_packets", "-show_entries", "packet=pts_time,pos,size", "-of", "json", str(file)
    ], stderr=subprocess.DEVNULL))["packets"]


def make_index(source, directory):
    if source.stat().st_size != SIZE:
        raise ValueError("Unexpected source length")
    packets = {round(float(p["pts_time"]) * 25): (int(p["pos"]), int(p["size"])) for p in probe(source)}
    result = {"source": SOURCE, "etag": ETAG, "size": SIZE, "clips": {}}
    with source.open("rb") as original:
        for clip_id, start in CLIPS.items():
            excerpt = directory / f"{start}.mp4"
            subprocess.run([
                "ffmpeg", "-v", "error", "-ss", str(start), "-i", str(source),
                "-t", "15", "-map", "0:v:0", "-map_metadata", "-1",
                "-c", "copy", "-movflags", "+faststart", str(excerpt)
            ], check=True, stderr=subprocess.DEVNULL)
            local = probe(excerpt)
            first = int(local[0]["pos"])
            with excerpt.open("rb") as remuxed:
                header = remuxed.read(first)
                # The mdat header ends at this exact offset. No video sample is retained.
                i = 0
                while i < len(header):
                    atom_size, atom_type = struct.unpack(">I4s", header[i:i+8])
                    if atom_type == b"mdat":
                        assert i + 8 == first
                        break
                    assert atom_type in (b"ftyp", b"moov", b"free") and atom_size >= 8
                    i += atom_size
                else:
                    raise ValueError("No mdat header")
                runs = []
                for p in local:
                    src, length = packets[start*25 + round(float(p["pts_time"])*25)]
                    assert length == int(p["size"]) and remuxed.tell() == int(p["pos"])
                    original.seek(src)
                    assert remuxed.read(length) == original.read(length)
                    runs.append([src, length])
                assert remuxed.tell() == excerpt.stat().st_size
            result["clips"][clip_id] = {"start": start, "header": base64.b64encode(header).decode(), "samples": runs}
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("official-media-index.json"))
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        data = make_index(args.source, Path(tmp))
    args.output.write_text(json.dumps(data, separators=(",", ":")) + "\n")
