package com.flowdesk.ticket.application;

import com.flowdesk.ticket.domain.Ticket;
import com.flowdesk.ticket.domain.TicketId;

import java.util.NoSuchElementException;
import java.util.Objects;

/**
 * Application use case orchestrating ticket approval.
 * Depends ONLY on domain models and application ports (zero infrastructure, Spring, or SQL).
 */
public final class ApproveTicketUseCase {

    private final TicketRepository ticketRepository;

    public ApproveTicketUseCase(TicketRepository ticketRepository) {
        this.ticketRepository = Objects.requireNonNull(ticketRepository, "ticketRepository must not be null");
    }

    public Ticket execute(TicketId ticketId, String approverId, long expectedVersion, String comment) {
        Objects.requireNonNull(ticketId, "ticketId must not be null");
        Ticket ticket = ticketRepository
                .findById(ticketId)
                .orElseThrow(() -> new NoSuchElementException("Ticket not found: " + ticketId.value()));

        ticket.approve(approverId, expectedVersion, comment);
        ticketRepository.save(ticket);
        return ticket;
    }
}
