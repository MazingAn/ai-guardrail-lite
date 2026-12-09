package com.flowdesk;

public class BudgetLedgerService {
    /** 调用点 2/5：部门预算扣减（重构后仍按旧 int 做减法 -> 编译器立刻拦截） */
    public int deductDepartmentBudget(int remainingBudgetYuan, Ticket ticket) {
        return remainingBudgetYuan - ticket.amount();
    }
}
