#!/usr/bin/env python3
"""English demo video: slides (PIL) + flite narration (ffmpeg), 1280x720."""
import os, subprocess, textwrap
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), "..")
TMP = os.path.join(ROOT, "docs", "_video_tmp"); os.makedirs(TMP, exist_ok=True)
B = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

SLIDES = [
 ("WarrantyVault",
  "SLA-backed warranty escrow in USDG, on Arbitrum",
  "Warranty Vault. A warranty is only a promise, until the money is locked."),
 ("The problem",
  "Shops sell warranties customers cannot verify.\nWhen a claim is ignored, there is no remedy.",
  "Small repair shops sell warranties every day. Customers cannot verify coverage, and when a claim is ignored, there is no remedy."),
 ("Lock the promise",
  "Shop issues a warranty and locks USDG in the vault.\nCoverage is verifiable by serial hash — no account needed.",
  "With Warranty Vault, the shop locks U S D G behind every warranty it issues. Anyone can verify coverage by serial hash, with no account."),
 ("Silence settles the claim",
  "Claim filed → SLA clock starts.\nApprove: customer paid. Reject: arbiter decides.\nSilent past SLA: automatic payout.",
  "A claim starts the shop own S L A clock. Approve, and the customer is paid. Reject, and a neutral arbiter decides. Stay silent past the S L A, and the customer is paid automatically."),
 ("Honest shops win",
  "Unclaimed deposits return after expiry.\nOn-chain stats make reputation verifiable.\n17 automated tests · Solidity · Arbitrum Sepolia",
  "Unclaimed deposits return to the shop after expiry, and on-chain statistics make reputation verifiable. Warranty Vault: honest shops can finally prove it."),
]

def slide(i, title, body):
    img = Image.new("RGB", (1280, 720), (11, 18, 32)); d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 1280, 14], fill=(47, 107, 255))
    d.text((80, 110), title, font=ImageFont.truetype(B, 64), fill=(232, 238, 252))
    y = 240
    for line in body.split("\n"):
        for part in textwrap.wrap(line, 52):
            d.text((80, y), part, font=ImageFont.truetype(R, 36), fill=(159, 179, 217)); y += 52
        y += 14
    d.text((80, 640), "WarrantyVault · Arbitrum Open House", font=ImageFont.truetype(R, 24), fill=(94, 224, 160))
    p = os.path.join(TMP, f"slide{i}.png"); img.save(p); return p

parts = []
for i, (title, body, narration) in enumerate(SLIDES):
    png = slide(i, title, body)
    wav = os.path.join(TMP, f"voice{i}.wav")
    subprocess.run(["ffmpeg", "-y", "-f", "lavfi", "-i", f"flite=text='{narration.replace(':',' -')}':voice=slt",
                    wav], check=True, capture_output=True)
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
        "format=duration", "-of", "csv=p=0", wav]))
    mp4 = os.path.join(TMP, f"part{i}.mp4")
    subprocess.run(["ffmpeg", "-y", "-loop", "1", "-i", png, "-i", wav,
                    "-t", str(dur + 0.6), "-c:v", "libx264", "-pix_fmt", "yuv420p",
                    "-r", "30", "-c:a", "aac", "-shortest", mp4], check=True, capture_output=True)
    parts.append(mp4); print(i, title, f"{dur:.1f}s")

lst = os.path.join(TMP, "list.txt")
open(lst, "w").write("".join(f"file '{os.path.abspath(p)}'\n" for p in parts))
out = os.path.join(ROOT, "docs", "demo.mp4")
subprocess.run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst,
                "-c", "copy", out], check=True, capture_output=True)
print("wrote", out, os.path.getsize(out), "bytes")
