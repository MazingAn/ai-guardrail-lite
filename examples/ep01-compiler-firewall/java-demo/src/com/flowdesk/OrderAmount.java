package com.flowdesk;

/**
 * 重构后的强语义金额值对象（Java 21 LTS record，仅一行无样板代码）。
 * 以分为单位并附带币种，彻底杜绝元/分混用。
 */
public record OrderAmount(int cents, String currency) {
    public double toYuan() {
        return cents / 100.0;
    }
}
