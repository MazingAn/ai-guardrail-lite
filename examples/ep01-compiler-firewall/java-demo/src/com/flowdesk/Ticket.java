package com.flowdesk;

public record Ticket(
        String ticketId,
        String title,
        // 重构前: int amount (单位: 元)
        // 重构后: OrderAmount amount
        OrderAmount amount
) {}
