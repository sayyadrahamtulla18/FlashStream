package io.flashstream.gateway.filter;

import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.OperatingSystemMXBean;

/**
 * Monitors JVM heap and OS CPU utilization to trigger proactive load shedding above 85%.
 */
public class LoadSheddingMonitor {

    private final double maxCpuLoad;
    private final double maxHeapUsage;

    public LoadSheddingMonitor(double maxCpuLoad, double maxHeapUsage) {
        this.maxCpuLoad = maxCpuLoad;
        this.maxHeapUsage = maxHeapUsage;
    }

    public boolean shouldShedLoad() {
        MemoryMXBean memoryBean = ManagementFactory.getMemoryMXBean();
        long maxHeap = memoryBean.getHeapMemoryUsage().getMax();
        long usedHeap = memoryBean.getHeapMemoryUsage().getUsed();
        if (maxHeap > 0 && ((double) usedHeap / maxHeap) > maxHeapUsage) {
            return true;
        }

        OperatingSystemMXBean osBean = ManagementFactory.getOperatingSystemMXBean();
        double loadAvg = osBean.getSystemLoadAverage();
        int cpus = osBean.getAvailableProcessors();
        if (loadAvg >= 0 && cpus > 0 && (loadAvg / cpus) > maxCpuLoad) {
            return true;
        }
        return false;
    }
}
