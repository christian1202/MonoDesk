#!/usr/bin/env python3
"""
Generates responsive WebP variants for the MonoDesk product photographs.

For every base image public/images/products/<name>.webp (1200x900) this writes:
  <name>-480.webp   480x360  (quality 80)
  <name>-800.webp   800x600  (quality 80)
Originals are never modified. Up-to-date variants are skipped, so re-running only
regenerates missing or outdated files (source newer than the variant, wrong
dimensions, or an unreadable/non-WebP file).

Run:  python3 scripts/render-responsive-images.py [--force] [--check] [--quiet]
  --force   regenerate every variant even when it already looks current
  --check   report missing/outdated variants without writing; exit 1 if any
  --quiet   only print the final summary
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "images" / "products"
WIDTHS = (480, 800)
QUALITY = 80
METHOD = 6
VARIANT_SUFFIXES = tuple(f"-{width}.webp" for width in WIDTHS)


def base_images() -> list[Path]:
    """Base product photographs only; never treat a generated variant as a source."""
    return sorted(
        path
        for path in OUT.glob("*.webp")
        if path.is_file() and not path.name.endswith(VARIANT_SUFFIXES)
    )


def target_size(width: int, height: int, target_width: int) -> tuple[int, int]:
    # Preserve the source aspect ratio; 1200x900 gives 480x360 and 800x600.
    return target_width, max(1, round(height * target_width / width))


def is_current(src: Path, dst: Path, expected: tuple[int, int]) -> bool:
    if not dst.is_file():
        return False
    try:
        if dst.stat().st_mtime_ns < src.stat().st_mtime_ns:
            return False
        with Image.open(dst) as image:
            return image.format == "WEBP" and image.size == expected
    except OSError:
        return False


def render_variant(src: Path, dst: Path, expected: tuple[int, int]) -> None:
    with Image.open(src) as image:
        rgb = image.convert("RGB")
        out = rgb if rgb.size == expected else rgb.resize(expected, Image.Resampling.LANCZOS)
        tmp = dst.with_name(f".{dst.name}.tmp")
        try:
            out.save(tmp, "WEBP", quality=QUALITY, method=METHOD)
            tmp.replace(dst)
        finally:
            if tmp.exists():
                tmp.unlink()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--force", action="store_true", help="regenerate every variant")
    parser.add_argument(
        "--check",
        action="store_true",
        help="report missing/outdated variants without writing; exit 1 if any",
    )
    parser.add_argument("--quiet", action="store_true", help="only print the final summary")
    args = parser.parse_args(argv)

    if not OUT.is_dir():
        print(f"error: {OUT} does not exist", file=sys.stderr)
        return 2

    bases = base_images()
    if not bases:
        print(f"error: no base WebP images in {OUT}", file=sys.stderr)
        return 2

    written = 0
    current = 0
    stale: list[tuple[Path, Path]] = []
    counts = {width: 0 for width in WIDTHS}
    byte_totals = {width: 0 for width in WIDTHS}

    for src in bases:
        with Image.open(src) as image:
            width, height = image.size
        for target_width in WIDTHS:
            if width < target_width:
                if not args.quiet:
                    print(
                        f"warning: {src.name} is {width}px wide; skipping {target_width}w",
                        file=sys.stderr,
                    )
                continue
            dst = src.with_name(f"{src.stem}-{target_width}.webp")
            expected = target_size(width, height, target_width)
            if not args.force and is_current(src, dst, expected):
                current += 1
            else:
                stale.append((src, dst))
                if not args.check:
                    render_variant(src, dst, expected)
                    written += 1
            if dst.is_file():
                counts[target_width] += 1
                byte_totals[target_width] += dst.stat().st_size

    for target_width in WIDTHS:
        print(
            f"{target_width}w: {counts[target_width]} files, "
            f"{byte_totals[target_width]:,} bytes"
        )
    total_bytes = sum(byte_totals.values())
    print(f"variants total: {sum(counts.values())} files, {total_bytes:,} bytes")
    print(
        f"base images: {len(bases)}; generated: {written}; already current: {current}; "
        f"missing/outdated remaining: {len(stale) if args.check else 0}"
    )
    if args.check and stale:
        for src, dst in stale[:20]:
            print(f"  stale/missing: {dst.name} (from {src.name})")
        if len(stale) > 20:
            print(f"  ... and {len(stale) - 20} more")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
