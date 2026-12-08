package com.flowdesk.ticket.application;

import com.flowdesk.ticket.domain.Ticket;
import com.flowdesk.ticket.domain.TicketId;

import java.util.Optional;

/**
 * Outbound persistence port owned by the application layer.
 * Implemented by infrastructure adapters (e.g. JDBC / PostgreSQL).
 */
public interface TicketRepository {

    Optional<Ticket> findById(TicketId id);

    void save(Ticket ticket);
}
