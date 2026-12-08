import io
from datetime import datetime, timedelta
from PIL import Image, ImageDraw
from sqlalchemy.orm import Session

from app.agents import RecoveryWorkflowOrchestrator
from app.models import ItemReport, User
from app.security import hash_password


def _create_sample_image_bytes(bg_color: tuple, shape_color: tuple, accent_color: tuple, shape: str = "bag") -> bytes:
    img = Image.new("RGB", (320, 320), bg_color)
    draw = ImageDraw.Draw(img)
    if shape == "bag":
        draw.rounded_rectangle([70, 60, 250, 265], radius=28, fill=shape_color, outline=accent_color, width=5)
        draw.arc([115, 25, 205, 85], start=180, end=360, fill=accent_color, width=8)
        draw.rectangle([95, 155, 225, 235], fill=accent_color)
    elif shape == "laptop":
        draw.rounded_rectangle([40, 80, 280, 220], radius=12, fill=shape_color, outline=accent_color, width=4)
        draw.polygon([(25, 225), (295, 225), (310, 255), (10, 255)], fill=accent_color)
    elif shape == "wallet":
        draw.rounded_rectangle([55, 95, 265, 230], radius=18, fill=shape_color, outline=accent_color, width=4)
        draw.line([(55, 140), (265, 140)], fill=accent_color, width=3)
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def ensure_demo_users(db: Session) -> dict[str, User]:
    specs = [
        ("owner@foundit.local", "Vijay (Item Owner)", "owner123", "user"),
        ("finder@foundit.local", "Priya (Finder / Desk)", "finder123", "user"),
        ("admin@foundit.local", "Campus Security Admin", "admin123", "admin"),
    ]
    users: dict[str, User] = {}
    for email, name, pwd, role in specs:
        u = db.query(User).filter(User.email == email).first()
        if not u:
            u = User(
                full_name=name,
                email=email,
                password_hash=hash_password(pwd),
                role=role,
            )
            db.add(u)
            db.flush()
        users[email] = u
    db.commit()
    return users


def seed_demo_data(db: Session) -> dict:
    users = ensure_demo_users(db)
    existing_count = db.query(ItemReport).count()
    if existing_count > 0:
        return {"seeded": False, "message": f"Database already has {existing_count} item reports."}

    owner = users["owner@foundit.local"]
    finder = users["finder@foundit.local"]
    now = datetime.utcnow()

    bag_found_bytes = _create_sample_image_bytes((235, 240, 248), (24, 42, 86), (56, 98, 175), "bag")
    bag_lost_bytes = _create_sample_image_bytes((232, 237, 245), (28, 45, 82), (62, 102, 170), "bag")
    laptop_bytes = _create_sample_image_bytes((240, 242, 245), (185, 192, 202), (110, 120, 135), "laptop")
    wallet_bytes = _create_sample_image_bytes((245, 238, 230), (112, 66, 36), (170, 115, 70), "wallet")

    orchestrator = RecoveryWorkflowOrchestrator(db)

    orchestrator.process_new_report(
        user=finder,
        fields={
            "report_type": "found",
            "title": "Navy Blue Canvas Backpack",
            "description": "Found a navy blue canvas backpack with dual padded straps and front zip pocket near the main concourse.",
            "category": "Bags",
            "color": "Navy",
            "brand": "Wildcraft",
            "material": "Canvas",
            "location": "Main Concourse",
            "incident_at": now - timedelta(hours=5),
            "hidden_attribute": "Blue airline baggage tag with initials R.S. inside the front pocket",
            "key_terms": "airline, baggage tag, r.s., initials",
        },
        image_bytes=bag_found_bytes,
        image_filename="demo_found_backpack.jpg",
    )

    orchestrator.process_new_report(
        user=finder,
        fields={
            "report_type": "found",
            "title": "Silver Aluminum Laptop",
            "description": "Silver Dell notebook laptop turned in at Central Library desk.",
            "category": "Electronics",
            "color": "Silver",
            "brand": "Dell",
            "material": "Aluminum",
            "location": "Central Library",
            "incident_at": now - timedelta(hours=3),
            "hidden_attribute": "Small orange cat sticker next to the trackpad",
            "key_terms": "cat sticker, orange, trackpad",
        },
        image_bytes=laptop_bytes,
        image_filename="demo_found_laptop.jpg",
    )

    orchestrator.process_new_report(
        user=finder,
        fields={
            "report_type": "found",
            "title": "Brown Leather Wallet",
            "description": "Bifold brown leather wallet found near Campus Canteen ground floor tables.",
            "category": "Wallet / Money",
            "color": "Brown",
            "brand": "Tommy Hilfiger",
            "material": "Leather",
            "location": "Campus Canteen - Ground Floor",
            "incident_at": now - timedelta(hours=2),
            "hidden_attribute": "Metro transit card ending in 4829 and a folded library receipt",
            "key_terms": "metro, 4829, library receipt",
        },
        image_bytes=wallet_bytes,
        image_filename="demo_found_wallet.jpg",
    )

    r1 = orchestrator.process_new_report(
        user=owner,
        fields={
            "report_type": "lost",
            "title": "Black Rucksack",
            "description": "Lost my dark blue Wildcraft rucksack with dual straps near the ticket counter earlier today.",
            "category": "Bags",
            "color": "Dark Blue",
            "brand": "Wildcraft",
            "material": "Canvas",
            "location": "Near Ticket Counter",
            "incident_at": now - timedelta(hours=6),
        },
        image_bytes=bag_lost_bytes,
        image_filename="demo_lost_rucksack.jpg",
    )

    r2 = orchestrator.process_new_report(
        user=owner,
        fields={
            "report_type": "lost",
            "title": "Grey Notebook Computer",
            "description": "Misplaced my grey Dell aluminum laptop in the library reading room.",
            "category": "Electronics",
            "color": "Grey",
            "brand": "Dell",
            "material": "Aluminum",
            "location": "Library Reading Room",
            "incident_at": now - timedelta(hours=4),
        },
    )

    return {
        "seeded": True,
        "items_created": 5,
        "matches_triggered": r1["matches_found"] + r2["matches_found"],
        "demo_accounts": [
            {"role": "owner", "email": "owner@foundit.local", "password": "owner123"},
            {"role": "finder", "email": "finder@foundit.local", "password": "finder123"},
            {"role": "admin", "email": "admin@foundit.local", "password": "admin123"},
        ],
    }
