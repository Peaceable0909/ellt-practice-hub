#!/usr/bin/env python3
"""Blends the several pictures drawn for one frame into one, which is what makes fast moves look blurred like a camera does.

Called by render.cjs with the path of a JSON list: [[output.png, [picture1.jpg, picture2.jpg, ...]], ...].
It writes each output and deletes the pictures it used. Needs numpy and Pillow."""
import json, os, sys
from multiprocessing import Pool

import numpy as np
from PIL import Image


def blend(job):
    out, files = job
    acc = None
    for f in files:
        a = np.asarray(Image.open(f).convert("RGB"), dtype=np.float32)
        acc = a if acc is None else acc + a
    Image.fromarray(np.clip(acc / len(files) + 0.5, 0, 255).astype(np.uint8)).save(out, compress_level=1)
    for f in files:
        os.remove(f)
    return out


if __name__ == "__main__":
    jobs = json.load(open(sys.argv[1]))
    with Pool(min(4, os.cpu_count() or 1)) as pool:
        for i, _ in enumerate(pool.imap_unordered(blend, jobs, chunksize=4)):
            if (i + 1) % 60 == 0:
                print(f"blended {i + 1} of {len(jobs)}", flush=True)
