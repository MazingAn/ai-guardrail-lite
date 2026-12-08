package com.flowdesk.ticket.domain;

import java.util.Objects;

/**
 * Pure domain aggregate for FlowDesk Ticket approval workflow.
 * Zero Spring, JPA, SQL, HTTP, or regex dependencies allowed.
 */
public final class Ticket {

    private final TicketId id;
    private final String title;
    private final String requesterId;
    private TicketStatus status;
    private long version;
    private String decisionBy;
    private String decisionNote;

    private Ticket(
            TicketId id,
            String title,
            String requesterId,
            TicketStatus status,
            long version,
            String decisionBy,
            String decisionNote) {
        this.id = Objects.requireNonNull(id, "id must not be null");
        this.title = validateTitle(title);
        this.requesterId = requireNonBlank(requesterId, "requesterId");
        this.status = Objects.requireNonNull(status, "status must not be null");
        if (version < 0) {
            throw new IllegalArgumentException("version must not be negative");
        }
        this.version = version;
        this.decisionBy = decisionBy;
        this.decisionNote = decisionNote;
    }

    public static Ticket createDraft(TicketId id, String title, String requesterId) {
        return new Ticket(id, title, requesterId, TicketStatus.DRAFT, 0L, null, null);
    }

    public static Ticket rehydrate(
            TicketId id,
            String title,
            String requesterId,
            TicketStatus status,
            long version,
            String decisionBy,
            String decisionNote) {
        return new Ticket(id, title, requesterId, status, version, decisionBy, decisionNote);
    }

    public void submit() {
        if (this.status != TicketStatus.DRAFT) {
            throw new IllegalStateException("Only DRAFT tickets can be submitted; current=" + this.status);
        }
        this.status = TicketStatus.SUBMITTED;
        this.version++;
    }

    public void approve(String approverId, long expectedVersion, String comment) {
        requireNonBlank(approverId, "approverId");
        verifyOptimisticVersion(expectedVersion);
        if (this.status != TicketStatus.SUBMITTED) {
            throw new IllegalStateException("Only SUBMITTED tickets can be approved; current=" + this.status);
        }
        if (this.requesterId.equals(approverId.trim())) {
            throw new IllegalArgumentException("Requester cannot self-approve their own ticket");
        }
        this.status = TicketStatus.APPROVED;
        this.decisionBy = approverId.trim();
        this.decisionNote = comment == null ? "" : comment.trim();
        this.version++;
    }

    public void reject(String approverId, long expectedVersion, String reason) {
        requireNonBlank(approverId, "approverId");
        verifyOptimisticVersion(expectedVersion);
        if (this.status != TicketStatus.SUBMITTED) {
            throw new IllegalStateException("Only SUBMITTED tickets can be rejected; current=" + this.status);
        }
        String cleanReason = requireNonBlank(reason, "reason");
        if (cleanReason.length() < 5) {
            throw new IllegalArgumentException("Rejection reason must be at least 5 characters");
        }
        this.status = TicketStatus.REJECTED;
        this.decisionBy = approverId.trim();
        this.decisionNote = cleanReason;
        this.version++;
    }

    private void verifyOptimisticVersion(long expectedVersion) {
        if (this.version != expectedVersion) {
            throw new IllegalStateException(
                    "Optimistic version conflict: expected=" + expectedVersion + ", actual=" + this.version);
        }
    }

    private static String validateTitle(String raw) {
        String clean = requireNonBlank(raw, "title");
        if (clean.length() > 120) {
            throw new IllegalArgumentException("title length must not exceed 120 characters");
        }
        return clean;
    }

    private static String requireNonBlank(String raw, String field) {
        if (raw == null || raw.trim().isEmpty()) {
            throw new IllegalArgumentException(field + " must not be blank");
        }
        return raw.trim();
    }

    public TicketId id() {
        return id;
    }

    public String title() {
        return title;
    }

    public String requesterId() {
        return requesterId;
    }

    public TicketStatus status() {
        return status;
    }

    public long version() {
        return version;
    }

    public String decisionBy() {
        return decisionBy;
    }

    public String decisionNote() {
        return decisionNote;
    }
}
