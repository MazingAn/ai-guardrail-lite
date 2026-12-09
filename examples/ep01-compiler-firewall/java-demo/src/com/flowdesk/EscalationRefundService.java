package com.flowdesk;

public class EscalationRefundService {
    /** 调用点 5/5（冷门分支）：二级驳回后跨月退票手续费计算 -> 即使从没运行过，编译器照样 0.5 秒精准揪出！ */
    public int calcCrossMonthRefundFee(Ticket ticket) {
        return ticket.amount() / 100;
    }
}
