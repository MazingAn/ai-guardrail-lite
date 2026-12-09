from __future__ import annotations

from models import Ticket


def calc_cross_month_refund_fee_fixed(ticket: Ticket) -> float:
    """
    演示：如果把下面这行改回 `return ticket.amount // 100`，
    在启用了本目录 pyproject.toml（mypy --strict / pyright strict）后，
    不用运行冷门分支就能在提交前直接报红：
      error: Unsupported operand types for // ("OrderAmount" and "int")
    """
    return round(ticket.amount.to_yuan() * 0.01, 2)


if __name__ == "__main__":
    from models import OrderAmount

    sample = Ticket("FD-2026-0812", "华东区设备采购报销单", OrderAmount(cents=680000, currency="CNY"))
    print(f"[OK] Python 补齐类型护栏修复后，冷门退票手续费(1%): {calc_cross_month_refund_fee_fixed(sample):.2f} 元")
