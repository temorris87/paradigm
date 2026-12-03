"""Today on this computer's calendar."""
from datetime import date

__all__ = ["local_today"]


def local_today() -> str:
    return date.today().isoformat()
