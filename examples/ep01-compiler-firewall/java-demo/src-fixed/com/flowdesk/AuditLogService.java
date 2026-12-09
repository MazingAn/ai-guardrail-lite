package com.flowdesk;

public class AuditLogService {
    public boolean isHighValueAudit(Ticket ticket) {
        return ticket.amount().cents() >= 10000_00;
    }
}
