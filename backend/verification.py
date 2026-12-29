"""A quality check and handling questionnaire. No inference of edibility."""

from hashlib import sha256
from io import BytesIO

from PIL import Image, ImageOps, ImageStat
from werkzeug.exceptions import BadRequest


def assess(photo, form):
    if not photo or photo.mimetype not in {"image/jpeg", "image/webp", "image/png"}:
        raise BadRequest("Choose a JPEG, PNG or WebP photo.")
    raw = photo.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        raise BadRequest("Choose a photo under 5 MB.")
    try:
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as im:
            if (
                Image.MIME.get(im.format) != photo.mimetype
                or im.width * im.height > 16_000_000
                or min(im.size) < 100
                or getattr(im, "n_frames", 1) != 1
            ):
                raise ValueError()
            im.verify()
        with Image.open(BytesIO(raw)) as im:
            im.thumbnail((960, 960))
            rgb = ImageOps.exif_transpose(im).convert("RGB")
            rgb.info.clear()
            stats = ImageStat.Stat(rgb.convert("L"))
            brightness, contrast = round(stats.mean[0]), round(stats.stddev[0])
            out = BytesIO()
            rgb.save(out, format="JPEG", quality=78, optimize=True)
    except (
        OSError,
        ValueError,
        SyntaxError,
        Image.DecompressionBombError,
        OverflowError,
    ) as err:
        raise BadRequest(
            "Unreadable photo. Use a single still image, at least 100 pixels per side and up to 16 MP."
        ) from err
    if out.tell() > 350000:
        raise BadRequest("Use a smaller photo.")
    if brightness < 24 or brightness > 238 or contrast < 9:
        raise BadRequest(
            "Photo too dark, bright or flat. Retake in even light with the whole item visible."
        )
    storage = form.get("storage")
    if storage not in ("Chilled", "Hot held", "Shelf stable", "Unknown"):
        raise BadRequest("Select a storage method.")
    if storage == "Unknown" or form.get("sealed") != "yes":
        raise BadRequest(
            "Do not offer food with unknown handling or inadequate packaging. Ask a qualified reviewer."
        )
    note = "Photo readable. Packaging and storage are donor declarations. Confirm allergens, temperature history, condition and date with the donor before collection. Decline if uncertain."
    return out.getvalue(), {
        "width": rgb.width,
        "height": rgb.height,
        "brightness": brightness,
        "contrast": contrast,
        "storage": storage,
        "sha256": sha256(raw).hexdigest(),
        "note": note,
    }
