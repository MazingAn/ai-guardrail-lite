package com.flowdesk.ticket.infrastructure;

import com.flowdesk.ticket.application.TicketRepository;
import com.flowdesk.ticket.domain.Ticket;
import com.flowdesk.ticket.domain.TicketId;
import com.flowdesk.ticket.domain.TicketStatus;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Objects;
import java.util.Optional;

/**
 * Outbound JDBC adapter implementing the application TicketRepository port.
 * This is the ONLY layer allowed to import java.sql.* / javax.sql.*.
 */
public final class JdbcTicketRepository implements TicketRepository {

    private static final String SELECT_SQL = """
            SELECT id, title, requester_id, status, version, decision_by, decision_note
            FROM fd_tickets
            WHERE id = ?
            """;

    private static final String UPSERT_SQL = """
            INSERT INTO fd_tickets (id, title, requester_id, status, version, decision_by, decision_note)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET
                title = EXCLUDED.title,
                status = EXCLUDED.status,
                version = EXCLUDED.version,
                decision_by = EXCLUDED.decision_by,
                decision_note = EXCLUDED.decision_note
            """;

    private final DataSource dataSource;

    public JdbcTicketRepository(DataSource dataSource) {
        this.dataSource = Objects.requireNonNull(dataSource, "dataSource must not be null");
    }

    @Override
    public Optional<Ticket> findById(TicketId id) {
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(SELECT_SQL)) {
            ps.setString(1, id.value());
            try (ResultSet rs = ps.executeQuery()) {
                if (!rs.next()) {
                    return Optional.empty();
                }
                Ticket ticket = Ticket.rehydrate(
                        TicketId.of(rs.getString("id")),
                        rs.getString("title"),
                        rs.getString("requester_id"),
                        TicketStatus.valueOf(rs.getString("status")),
                        rs.getLong("version"),
                        rs.getString("decision_by"),
                        rs.getString("decision_note"));
                return Optional.of(ticket);
            }
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to load ticket " + id.value(), e);
        }
    }

    @Override
    public void save(Ticket ticket) {
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(UPSERT_SQL)) {
            ps.setString(1, ticket.id().value());
            ps.setString(2, ticket.title());
            ps.setString(3, ticket.requesterId());
            ps.setString(4, ticket.status().name());
            ps.setLong(5, ticket.version());
            ps.setString(6, ticket.decisionBy());
            ps.setString(7, ticket.decisionNote());
            ps.executeUpdate();
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to persist ticket " + ticket.id().value(), e);
        }
    }
}
