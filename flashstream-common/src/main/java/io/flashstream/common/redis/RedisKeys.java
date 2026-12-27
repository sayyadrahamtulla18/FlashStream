package io.flashstream.common.redis;

/**
 * Centralized Redis key schema matching FlashStream PRD Section 5.
 */
public final class RedisKeys {

    private RedisKeys() {
    }

    public static String saleStock(String saleId) {
        return "flashstream:sale:" + saleId + ":stock";
    }

    public static String saleMeta(String saleId) {
        return "flashstream:sale:" + saleId + ":meta";
    }

    public static String saleClaimedUsers(String saleId) {
        return "flashstream:sale:" + saleId + ":claimed_users";
    }

    public static String reservation(String reservationId) {
        return "flashstream:reservation:" + reservationId;
    }

    public static String idempotency(String requestId) {
        return "flashstream:idempotency:" + requestId;
    }

    public static String catalogLock(String productId) {
        return "flashstream:lock:catalog:" + productId;
    }

    public static String catalogProduct(String productId) {
        return "flashstream:catalog:product:" + productId;
    }

    public static String waitingRoomQueue(String saleId) {
        return "flashstream:queue:" + saleId + ":fifo";
    }

    public static String waitingRoomAdmitted(String saleId) {
        return "flashstream:queue:" + saleId + ":admitted";
    }

    public static String bloomUsers() {
        return "flashstream:bloom:users";
    }
}
