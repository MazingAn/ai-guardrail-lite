from dataclasses import dataclass


@dataclass(frozen=True)
class OrderAmount:
    """重构后的强语义金额值对象：以分为单位，附带币种，避免元/分混用。"""
    cents: int
    currency: str = "CNY"

    def to_yuan(self) -> float:
        return self.cents / 100.0


@dataclass(frozen=True)
class Ticket:
    ticket_id: str
    title: str
    # 重构前: amount: int (单位: 元)
    # 重构后: amount: OrderAmount
    amount: OrderAmount
