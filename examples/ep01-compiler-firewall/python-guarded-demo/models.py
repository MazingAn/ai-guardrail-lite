from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class OrderAmount:
    """不可变强类型金额值对象（生产后端推荐配合 Pydantic v2 strict=True）。"""

    cents: int
    currency: str = "CNY"

    def to_yuan(self) -> float:
        return self.cents / 100.0


@dataclass(frozen=True, slots=True)
class Ticket:
    ticket_id: str
    title: str
    amount: OrderAmount
