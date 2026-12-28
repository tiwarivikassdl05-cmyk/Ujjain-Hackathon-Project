"""Interactively update the password for a MineGuard AI user with hidden input.

Uses app.auth.get_password_hash (exact same bcrypt hashing as the backend).
Never prints, logs, or writes the plaintext password anywhere.
"""
import getpass
import os
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "packages", "backend"))

from dotenv import load_dotenv

load_dotenv(os.path.join(ROOT, ".env"))

from app.auth import get_password_hash
from app.db import SessionLocal
from app.models.user import User


def main() -> int:
    username = sys.argv[1] if len(sys.argv) > 1 else os.getenv("MINEGUARD_USERNAME", "vikas@69")

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == username).first()
        if not user:
            print(f"Error: user '{username}' not found in database.", file=sys.stderr)
            return 1

        pw1 = getpass.getpass(f"New password for '{username}' (hidden): ")
        if not pw1:
            print("Error: password cannot be empty.", file=sys.stderr)
            return 1
        if len(pw1.encode("utf-8")) > 72:
            print("Note: bcrypt uses the first 72 UTF-8 bytes of a password.")
        pw2 = getpass.getpass("Confirm new password (hidden): ")
        if pw1 != pw2:
            print("Error: passwords do not match. Nothing changed.", file=sys.stderr)
            return 1

        user.password_hash = get_password_hash(pw1)
        db.commit()
        print(f"Updated password hash for '{username}' (role={user.role}).")
        print("Reminder: also update MINEGUARD_PASSWORD in your local .env if you re-seed or run demo scripts.")
        return 0
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
