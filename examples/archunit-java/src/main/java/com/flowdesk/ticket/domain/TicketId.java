package com.flowdesk.ticket.domain;

import java.util.Objects;

/**
 * Strongly-typed value object for a FlowDesk ticket identifier (e.g. TK-2026-0001).
 * Pure Java 21 record with zero external framework or regex dependencies.
 */
public record TicketId(String value) {

    public TicketId {
        Objects.requireNonNull(value, "TicketId must not be null");
        String trimmed = value.trim();
        if (trimmed.isEmpty() || trimmed.length() > 64) {
            throw new IllegalArgumentException("TicketId length must be between 1 and 64");
        }
        value = trimmed;
    }

    public static TicketId of(String raw) {
        return new TicketId(raw);
    }
}
