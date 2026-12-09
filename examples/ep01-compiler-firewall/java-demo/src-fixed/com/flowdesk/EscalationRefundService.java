package com.flowdesk;

public class EscalationRefundService {
    public int calcCrossMonthRefundFeeCents(Ticket ticket) {
        return ticket.amount().cents() / 100;
    }
}
