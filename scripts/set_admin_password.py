"""Interactively update the admin password in BOTH SQLite DB and local .env.

- Reads the new password once (typed twice) with hidden input (getpass).
- Hashes using app.auth.get_password_hash (exact same bcrypt hashing as backend).
- Safely quotes MINEGUARD_PASSWORD in .env and verifies round-trip with python-dotenv
  (interpolate=True, matching load_dotenv() defaults) before modifying anything.
- Keeps every other line/value in .env untouched and never prints secrets.
- Uses two-phase flush -> atomic .env swap -> DB commit, rolling back .env on DB failure.
"""
import argparse
import getpass
import io
import os
import stat
import sys
import tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "packages", "backend"))

from dotenv import dotenv_values
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.auth import get_password_hash, verify_password
from app.models.user import User


def format_env_value(value: str) -> str:
    """Format a value for .env using single quotes with escaped backslash/quote."""
    escaped = value.replace("\\", "\\\\").replace("'", "\\'")
    return f"'{escaped}'"


def verify_dotenv_roundtrip(formatted_value: str, expected: str) -> bool:
    """Confirm python-dotenv reads the value back identically with default interpolation."""
    sample = f"MINEGUARD_PASSWORD={formatted_value}\n"
    parsed = dotenv_values(stream=io.StringIO(sample), interpolate=True)
    return parsed.get("MINEGUARD_PASSWORD") == expected


def replace_env_password_line(raw_text: str, formatted_value: str) -> str:
    """Replace only MINEGUARD_PASSWORD=... preserving every other line verbatim."""
    newline = "\r\n" if "\r\n" in raw_text else "\n"
    lines = raw_text.splitlines(keepends=True)
    new_line = f"MINEGUARD_PASSWORD={formatted_value}{newline}"
    out = []
    replaced = False
    for line in lines:
        stripped = line.lstrip()
        if stripped.startswith("MINEGUARD_PASSWORD="):
            if not replaced:
                out.append(new_line)
                replaced = True
            # Drop duplicate MINEGUARD_PASSWORD lines if any existed
        else:
            out.append(line)
    if not replaced:
        if out and not out[-1].endswith(("\n", "\r")):
            out[-1] = out[-1] + newline
        out.append(new_line)
    return "".join(out)


def write_env_atomic(env_path: str, content: bytes, mode: int | None) -> None:
    """Write bytes to a temp file in the same directory and atomically replace env_path."""
    directory = os.path.dirname(os.path.abspath(env_path)) or "."
    fd, tmp_path = tempfile.mkstemp(prefix=".env.tmp.", dir=directory)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(content)
            f.flush()
            os.fsync(f.fileno())
        if mode is not None:
            os.chmod(tmp_path, mode)
        else:
            os.chmod(tmp_path, stat.S_IRUSR | stat.S_IWUSR)
        os.replace(tmp_path, env_path)
    except Exception:
        if os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
        raise


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(
        description="Update admin password in both the SQLite DB and local .env (hidden input)."
    )
    ap.add_argument("username", nargs="?", default=None, help="Username to update (defaults to MINEGUARD_USERNAME in .env).")
    ap.add_argument("--env-path", default=os.path.join(ROOT, ".env"), help="Path to .env file.")
    ap.add_argument("--db-path", default=os.path.join(ROOT, "conveyorguard.db"), help="Path to SQLite database file.")
    return ap.parse_args()


def main() -> int:
    args = parse_args()
    env_path = os.path.abspath(args.env_path)
    db_path = os.path.abspath(args.db_path)

    if not os.path.isfile(db_path):
        print(f"Error: database file not found at {db_path}. Nothing changed.", file=sys.stderr)
        return 1
    if not os.path.isfile(env_path):
        print(f"Error: .env file not found at {env_path}. Nothing changed.", file=sys.stderr)
        return 1

    try:
        with open(env_path, "rb") as f:
            old_env_bytes = f.read()
        old_env_text = old_env_bytes.decode("utf-8")
        old_mode = stat.S_IMODE(os.stat(env_path).st_mode)
    except Exception as e:
        print(f"Error: could not read {env_path} ({e}). Nothing changed.", file=sys.stderr)
        return 1

    existing_env = dotenv_values(stream=io.StringIO(old_env_text), interpolate=False)
    username = args.username or existing_env.get("MINEGUARD_USERNAME") or "vikas@69"

    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    Session = sessionmaker(bind=engine)
    db = Session()
    env_swapped = False

    try:
        user = db.query(User).filter(User.username == username).first()
        if not user:
            print(f"Error: user '{username}' not found in {db_path}. Nothing changed.", file=sys.stderr)
            return 1

        pw1 = getpass.getpass(f"New password for '{username}' (hidden): ")
        if not pw1:
            print("Error: password cannot be empty. Nothing changed.", file=sys.stderr)
            return 1
        if "\n" in pw1 or "\r" in pw1:
            print("Error: password cannot contain newline characters. Nothing changed.", file=sys.stderr)
            return 1
        if len(pw1.encode("utf-8")) > 72:
            print("Error: password exceeds bcrypt's 72 UTF-8 byte limit. Nothing changed.", file=sys.stderr)
            return 1

        pw2 = getpass.getpass("Confirm new password (hidden): ")
        if pw1 != pw2:
            print("Error: passwords do not match. Nothing changed.", file=sys.stderr)
            return 1

        formatted = format_env_value(pw1)
        if not verify_dotenv_roundtrip(formatted, pw1):
            print(
                "Error: this password contains a sequence (such as ${...}) that python-dotenv "
                "cannot read back literally from .env. Choose a different password. Nothing changed.",
                file=sys.stderr,
            )
            return 1

        new_env_text = replace_env_password_line(old_env_text, formatted)
        # Double-check all other keys remain identical (without printing any values)
        new_env_parsed = dotenv_values(stream=io.StringIO(new_env_text), interpolate=False)
        old_env_parsed = dotenv_values(stream=io.StringIO(old_env_text), interpolate=False)
        other_keys = set(old_env_parsed.keys()) - {"MINEGUARD_PASSWORD"}
        if any(new_env_parsed.get(k) != old_env_parsed.get(k) for k in other_keys):
            print("Error: safety check failed — another .env key would have changed. Nothing changed.", file=sys.stderr)
            return 1

        new_env_interp = dotenv_values(stream=io.StringIO(new_env_text), interpolate=True)
        if new_env_interp.get("MINEGUARD_PASSWORD") != pw1:
            print("Error: .env round-trip verification failed. Nothing changed.", file=sys.stderr)
            return 1

        # Phase 1: Stage DB hash update inside transaction (not committed yet)
        new_hash = get_password_hash(pw1)
        if not verify_password(pw1, new_hash):
            print("Error: generated bcrypt hash failed self-verification. Nothing changed.", file=sys.stderr)
            return 1
        user.password_hash = new_hash
        db.flush()

        # Phase 2: Atomically replace .env
        try:
            write_env_atomic(env_path, new_env_text.encode("utf-8"), old_mode)
            env_swapped = True
        except Exception as e:
            db.rollback()
            print(f"Error: failed to update .env ({e}). Database rolled back; neither file changed.", file=sys.stderr)
            return 1

        # Phase 3: Commit DB transaction (if this fails, restore original .env immediately)
        try:
            db.commit()
        except Exception as e:
            db.rollback()
            try:
                write_env_atomic(env_path, old_env_bytes, old_mode)
                print(
                    f"Error: database commit failed ({e}). Original .env restored; database and .env remain in sync.",
                    file=sys.stderr,
                )
            except Exception as restore_err:
                print(
                    f"CRITICAL: database commit failed ({e}) AND restoring .env failed ({restore_err}). "
                    "Restore .env manually and re-run this script.",
                    file=sys.stderr,
                )
            return 1

        # Final post-write read-back check (never print secrets)
        final_env = dotenv_values(env_path, interpolate=True)
        refreshed_user = db.query(User).filter(User.username == username).first()
        if (
            final_env.get("MINEGUARD_PASSWORD") != pw1
            or not refreshed_user
            or not verify_password(pw1, refreshed_user.password_hash)
        ):
            print("WARNING: post-update verification failed! Inspect DB and .env manually.", file=sys.stderr)
            return 1

        print(f"Success: updated password for '{username}' (role={refreshed_user.role}) in BOTH database and .env.")
        print("Other .env entries were preserved unchanged, and round-trip verification passed.")
        return 0
    except KeyboardInterrupt:
        db.rollback()
        if env_swapped:
            try:
                write_env_atomic(env_path, old_env_bytes, old_mode)
            except OSError:
                pass
        print("\nCancelled. Nothing changed.", file=sys.stderr)
        return 130
    finally:
        db.close()
        engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
