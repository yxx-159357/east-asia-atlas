"""Build 30 z4 overview tiles from the existing 512 px z5 Mapzen relief tiles.
Usage: python tools/terrain_overview.py [terrain-directory]
By default use the same independent output tree as relief.py.
"""
from pathlib import Path
import os
import sys
import numpy as np
import imagecodecs

def build(root):
    for x in range(10, 16):
        for y in range(3, 8):
            tile = np.empty((512, 512, 3), dtype=np.uint8)
            for i in range(2):
                for j in range(2):
                    src = root / f'5-{2*x+i}-{2*y+j}.webp'
                    raw = imagecodecs.webp_decode(src.read_bytes())
                    # Average 2×2 samples with an integer accumulator, aligned to the same grid.
                    rgb = raw.reshape(256, 2, 256, 2, 3).sum(axis=(1, 3), dtype=np.uint16)
                    tile[j*256:(j+1)*256, i*256:(i+1)*256] = (rgb+2)//4
            (root / f'4-{x}-{y}.webp').write_bytes(imagecodecs.webp_encode(tile, level=86, lossless=False))

if __name__ == '__main__':
    out = Path(os.environ.get('ATLAS_OUTPUTS', Path(__file__).parent / 'rebuilt'))
    build(Path(sys.argv[1]) if len(sys.argv)>1 else out / 'terrain')
