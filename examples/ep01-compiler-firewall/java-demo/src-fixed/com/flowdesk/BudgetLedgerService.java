package com.flowdesk;

public class BudgetLedgerService {
    public int deductDepartmentBudgetCents(int remainingBudgetCents, Ticket ticket) {
        return remainingBudgetCents - ticket.amount().cents();
    }
}
