package com.flowdesk.ticket.domain;

/**
 * Explicit ticket lifecycle state machine.
 * Never infer or branch business state from Chinese natural-language strings.
 */
public enum TicketStatus {
    DRAFT,
    SUBMITTED,
    APPROVED,
    REJECTED;

    public boolean isTerminal() {
        return this == APPROVED || this == REJECTED;
    }
}
