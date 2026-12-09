from models import Ticket


def calc_cross_month_refund_fee(ticket: Ticket) -> int:
    """
    调用点 5/5（冷门分支 —— AI 重构时漏改！）
    业务场景：二级驳回后跨月退票，按原金额 1% 收取冲正手续费。
    隐患：这里仍然把 ticket.amount 当成旧版 int（元）直接做整除！
    Python 启动不会报错，主路径测试也不会覆盖到它，直到线上触发才崩。
    """
    return ticket.amount // 100
