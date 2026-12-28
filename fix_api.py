with open("packages/backend/app/api/v1/telemetry.py", "r") as f:
    content = f.read()

import re
if "from sqlalchemy.exc import IntegrityError" not in content:
    content = content.replace("from sqlalchemy.exc import SQLAlchemyError", "from sqlalchemy.exc import SQLAlchemyError, IntegrityError")

new_catch = """    except IntegrityError as e:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Database constraint violated: Sequence number must be unique per device")
    except Exception as e:"""

content = content.replace("    except Exception as e:", new_catch)

with open("packages/backend/app/api/v1/telemetry.py", "w") as f:
    f.write(content)
