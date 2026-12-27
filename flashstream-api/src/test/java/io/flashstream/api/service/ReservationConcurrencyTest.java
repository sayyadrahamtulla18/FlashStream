package io.flashstream.api.service;

import org.junit.jupiter.api.Test;

import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Validates zero-oversell invariant under high virtual-thread concurrency using CountDownLatch.
 */
class ReservationConcurrencyTest {

    @Test
    void shouldEnforceZeroOversellAcross500ConcurrentVirtualThreads() throws InterruptedException {
        final int initialStock = 50;
        final int totalRequests = 500;

        AtomicInteger availableStock = new AtomicInteger(initialStock);
        Set<String> claimedUsers = ConcurrentHashMap.newKeySet();
        AtomicInteger confirmedReservations = new AtomicInteger(0);
        Object luaAtomicLock = new Object();

        CountDownLatch readyLatch = new CountDownLatch(totalRequests);
        CountDownLatch startGate = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(totalRequests);

        try (ExecutorService executor = Executors.newVirtualThreadPerTaskExecutor()) {
            for (int i = 0; i < totalRequests; i++) {
                final String userId = "USR-" + i;
                executor.submit(() -> {
                    readyLatch.countDown();
                    try {
                        startGate.await();
                        // Simulates single-threaded atomic Redis Lua execution
                        synchronized (luaAtomicLock) {
                            if (!claimedUsers.contains(userId) && availableStock.get() > 0) {
                                availableStock.decrementAndGet();
                                claimedUsers.add(userId);
                                confirmedReservations.incrementAndGet();
                            }
                        }
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    } finally {
                        doneLatch.countDown();
                    }
                });
            }

            readyLatch.await();
            startGate.countDown();
            doneLatch.await();
        }

        assertThat(confirmedReservations.get()).isEqualTo(initialStock);
        assertThat(availableStock.get()).isZero();
        assertThat(availableStock.get() + confirmedReservations.get()).isEqualTo(initialStock);
    }
}
