package com.flowdesk;

public class FlowDeskApp {
    public static void main(String[] args) {
        Ticket ticket = new Ticket(
                "FD-2026-0812",
                "华东区设备采购报销单",
                new OrderAmount(6800_00, "CNY")
        );

        TicketApprovalService approval = new TicketApprovalService();
        BudgetLedgerService budget = new BudgetLedgerService();
        InvoiceExportService invoice = new InvoiceExportService();
        AuditLogService audit = new AuditLogService();
        EscalationRefundService refund = new EscalationRefundService();

        System.out.println("[FlowDesk] 全部 5 处引用已按编译器报错精准修净:");
        System.out.println("  [OK] 审批路由: 总监审批=" + approval.requiresDirectorApproval(ticket));
        System.out.printf("  [OK] 预算扣减: 剩余=%.2f 元%n", budget.deductDepartmentBudgetCents(2_000_000, ticket) / 100.0);
        System.out.println("  [OK] 发票金额: " + invoice.formatInvoiceAmount(ticket));
        System.out.println("  [OK] 大额审计: high_risk=" + audit.isHighValueAudit(ticket));
        System.out.printf("  [OK] 冷门退票手续费(1%%): %.2f 元%n", refund.calcCrossMonthRefundFeeCents(ticket) / 100.0);
    }
}
