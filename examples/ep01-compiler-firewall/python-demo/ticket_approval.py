from models import Ticket


def requires_director_approval(ticket: Ticket) -> bool:
    """调用点 1/5（AI 已改）：金额超过 5000 元需总监审批。"""
    return ticket.amount.cents > 5000_00
