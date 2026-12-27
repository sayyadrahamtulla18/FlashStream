package io.flashstream.worker;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class FlashStreamWorkerApplication {

    public static void main(String[] args) {
        SpringApplication.run(FlashStreamWorkerApplication.class, args);
    }
}
