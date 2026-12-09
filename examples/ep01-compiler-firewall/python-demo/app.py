import argparse
from models import OrderAmount, Ticket
from ticket_approval import requires_director_approval
from budget_ledger import deduct_department_budget
from invoice_export import format_invoice_amount
from audit_log import is_high_value_audit
from escalation_refund import calc_cross_month_refund_fee


def run_normal_flow(ticket: Ticket) -> None:
    print(f"[FlowDesk] 处理常规报销工单: {ticket.ticket_id} ({ticket.title})")
    need_director = requires_director_approval(ticket)
    remaining = deduct_department_budget(2_000_000, ticket)
    invoice_str = format_invoice_amount(ticket)
    high_risk = is_high_value_audit(ticket)

    print(f"  [OK] 审批路由: 总监审批={need_director}")
    print(f"  [OK] 预算扣减: 剩余={remaining / 100:.2f} 元")
    print(f"  [OK] 发票金额: {invoice_str}")
    print(f"  [OK] 大额审计: high_risk={high_risk}")
    print("[OK] 常规主路径执行完毕，零报错！")


def run_cold_refund_flow(ticket: Ticket) -> None:
    print(f"[FlowDesk] 两周后线上触发冷门分支：二级驳回后跨月退票 ({ticket.ticket_id})...")
    fee = calc_cross_month_refund_fee(ticket)
    print(f"  [OK] 退票冲正手续费: {fee}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="FlowDesk Python 重构漏改隐患演示")
    parser.add_argument(
        "--mode",
        choices=["normal", "cold-refund"],
        default="normal",
        help="normal=常规主流程(全绿通过); cold-refund=触发冷门退票分支(运行期暴雷)",
    )
    args = parser.parse_args()

    sample_ticket = Ticket(
        ticket_id="FD-2026-0812",
        title="华东区设备采购报销单",
        amount=OrderAmount(cents=6800_00, currency="CNY"),
    )

    if args.mode == "normal":
        run_normal_flow(sample_ticket)
    else:
        run_cold_refund_flow(sample_ticket)
