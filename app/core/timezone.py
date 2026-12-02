from datetime import datetime
from zoneinfo import ZoneInfo

WIB = ZoneInfo("Asia/Jakarta")


def now_wib() -> datetime:
    """Mengembalikan waktu saat ini dalam zona waktu WIB (GMT+7) yang aware."""
    return datetime.now(WIB)


def now_wib_naive() -> datetime:
    """Mengembalikan waktu saat ini dalam jam WIB (GMT+7) tanpa tzinfo untuk kolom DateTime standar."""
    return datetime.now(WIB).replace(tzinfo=None)
