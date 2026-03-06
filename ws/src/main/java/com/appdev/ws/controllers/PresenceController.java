package com.appdev.ws.controllers;

import com.appdev.ws.config.WebSocketEventListener;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Set;

@RestController
@RequestMapping("/api/presence")
@CrossOrigin(origins = "http://localhost:5173")
public class PresenceController {

    private final WebSocketEventListener eventListener;

    public PresenceController(WebSocketEventListener eventListener) {
        this.eventListener = eventListener;
    }

    @GetMapping("/online")
    public ResponseEntity<Set<String>> getOnlineUsers() {
        return ResponseEntity.ok(eventListener.getOnlineUsers());
    }
}
