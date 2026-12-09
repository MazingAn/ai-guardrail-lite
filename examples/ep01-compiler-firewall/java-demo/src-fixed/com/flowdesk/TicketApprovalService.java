package com.flowdesk;

public class TicketApprovalService {
    public boolean requiresDirectorApproval(Ticket ticket) {
        return ticket.amount().cents() > 5000_00;
    }
}
