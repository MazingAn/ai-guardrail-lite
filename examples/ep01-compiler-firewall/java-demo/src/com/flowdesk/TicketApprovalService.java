package com.flowdesk;

public class TicketApprovalService {
    /** 调用点 1/5：金额超过 5000 元需总监审批（重构后仍按旧 int 比较 -> 编译器立刻拦截） */
    public boolean requiresDirectorApproval(Ticket ticket) {
        return ticket.amount() > 5000;
    }
}
