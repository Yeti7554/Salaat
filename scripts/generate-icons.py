"""Rasterize the simple circle geometry in icons/salaat.svg with no dependencies.

Run from any directory with: python3 scripts/generate-icons.py
"""
from pathlib import Path
import struct
import zlib
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
NS = {'svg': 'http://www.w3.org/2000/svg'}
svg = ET.parse(ROOT / 'icons/salaat.svg').getroot()
background, moon = svg.findall('svg:circle', NS)
cutout = svg.find('svg:defs/svg:mask/svg:circle', NS)


def inside(circle, x, y):
    return (x - float(circle.attrib['cx'])) ** 2 + (y - float(circle.attrib['cy'])) ** 2 <= float(circle.attrib['r']) ** 2


def color(circle):
    value = circle.attrib['fill'].lstrip('#')
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def chunk(kind, data):
    return struct.pack('!I', len(data)) + kind + data + struct.pack('!I', zlib.crc32(kind + data) & 0xffffffff)


for size in (16, 32, 48, 128):
    pixels = bytearray()
    samples = 8
    for y in range(size):
        pixels.append(0)  # PNG filter: None
        for x in range(size):
            total = [0, 0, 0]
            covered = 0
            for sy in range(samples):
                for sx in range(samples):
                    px = (x + (sx + 0.5) / samples) * 128 / size
                    py = (y + (sy + 0.5) / samples) * 128 / size
                    if not inside(background, px, py):
                        continue
                    fill = moon if inside(moon, px, py) and not inside(cutout, px, py) else background
                    rgb = color(fill)
                    covered += 1
                    for channel in range(3):
                        total[channel] += rgb[channel]
            pixels.extend(round(value / covered) if covered else 0 for value in total)
            pixels.append(round(255 * covered / samples ** 2))
    data = b'\x89PNG\r\n\x1a\n'
    data += chunk(b'IHDR', struct.pack('!2I5B', size, size, 8, 6, 0, 0, 0))
    data += chunk(b'IDAT', zlib.compress(pixels, 9))
    data += chunk(b'IEND', b'')
    (ROOT / f'{size}.png').write_bytes(data)
    print(f'Generated {size}.png ({size} × {size})')
