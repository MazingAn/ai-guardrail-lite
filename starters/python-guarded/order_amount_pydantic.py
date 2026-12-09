"""
Python 强语义值对象示范（Pydantic v2）：
替代满天飞的裸 int / 裸 dict[str, Any]，让非法字段与类型错配在入口就被拦死。
"""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field


class OrderAmount(BaseModel):
    # strict=True 禁止隐式把 "6800" 悄悄转成 int；frozen=True 不可变；extra="forbid" 拒收未知脏字段
    model_config = ConfigDict(strict=True, frozen=True, extra="forbid")

    cents: int = Field(ge=0, description="金额（分）")
    currency: str = Field(min_length=3, max_length=3, description="ISO 币种，如 CNY / USD")

    def to_yuan(self) -> float:
        return self.cents / 100.0


class Ticket(BaseModel):
    model_config = ConfigDict(strict=True, frozen=True, extra="forbid")

    ticket_id: str
    title: str
    amount: OrderAmount
