from models import Ticket


def deduct_department_budget(remaining_budget_cents: int, ticket: Ticket) -> int:
    """调用点 2/5（AI 已改）：从部门预算中扣减工单报销金额。"""
    return remaining_budget_cents - ticket.amount.cents
