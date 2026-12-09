package com.flowdesk;

public record OrderAmount(int cents, String currency) {
    public double toYuan() {
        return cents / 100.0;
    }
}
