package com.flowdesk;

public class AuditLogService {
    /** 调用点 4/5：大额审计台账判定（重构后仍按旧 int 比较 -> 编译器立刻拦截） */
    public boolean isHighValueAudit(Ticket ticket) {
        return ticket.amount() >= 10000;
    }
}
