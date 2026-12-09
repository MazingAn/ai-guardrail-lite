package com.flowdesk;

public class InvoiceExportService {
    /** 调用点 3/5：财务发票导出（重构后仍按旧 int 赋值 -> 编译器立刻拦截） */
    public String formatInvoiceAmount(Ticket ticket) {
        int yuan = ticket.amount();
        return String.format("CNY %d.00", yuan);
    }
}
