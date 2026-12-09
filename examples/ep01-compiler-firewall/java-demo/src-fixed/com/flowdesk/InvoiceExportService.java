package com.flowdesk;

public class InvoiceExportService {
    public String formatInvoiceAmount(Ticket ticket) {
        return String.format("%s %.2f", ticket.amount().currency(), ticket.amount().toYuan());
    }
}
