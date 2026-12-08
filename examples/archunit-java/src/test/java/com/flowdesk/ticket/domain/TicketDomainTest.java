package com.flowdesk.ticket.domain;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Pure domain unit test (zero Spring context, sub-millisecond execution).
 */
class TicketDomainTest {

    @Test
    void submitAndApproveIncrementsVersionAndReachesTerminalState() {
        Ticket ticket = Ticket.createDraft(TicketId.of("TK-2026-0001"), "Provision CI runner", "requester-01");
        assertEquals(TicketStatus.DRAFT, ticket.status());
        assertEquals(0L, ticket.version());

        ticket.submit();
        assertEquals(TicketStatus.SUBMITTED, ticket.status());
        assertEquals(1L, ticket.version());

        ticket.approve("approver-02", 1L, "Verified architecture boundaries");
        assertEquals(TicketStatus.APPROVED, ticket.status());
        assertEquals(2L, ticket.version());
        assertTrue(ticket.status().isTerminal());
    }

    @Test
    void requesterCannotSelfApprove() {
        Ticket ticket = Ticket.createDraft(TicketId.of("TK-2026-0002"), "Database index update", "user-100");
        ticket.submit();

        assertThrows(IllegalArgumentException.class, () -> ticket.approve("user-100", 1L, "self"));
    }

    @Test
    void staleVersionTriggersOptimisticLockFailure() {
        Ticket ticket = Ticket.createDraft(TicketId.of("TK-2026-0003"), "Audit retention policy", "user-100");
        ticket.submit();

        assertThrows(IllegalStateException.class, () -> ticket.approve("approver-02", 0L, "stale"));
    }
}
