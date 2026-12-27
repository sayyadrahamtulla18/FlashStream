package io.flashstream.api;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class FlashStreamApiApplication {

    public static void main(String[] args) {
        SpringApplication.run(FlashStreamApiApplication.class, args);
    }
}
