from models import Ticket


def is_high_value_audit(ticket: Ticket) -> bool:
    """调用点 4/5（AI 已改）：单笔 >= 10000 元进入大额审计台账。"""
    return ticket.amount.cents >= 10000_00
