from models import Ticket


def format_invoice_amount(ticket: Ticket) -> str:
    """调用点 3/5（AI 已改）：导出财务发票标准金额格式。"""
    return f"{ticket.amount.currency} {ticket.amount.to_yuan():.2f}"
