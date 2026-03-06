package com.appdev.ws.config;

import com.appdev.ws.dto.Message;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class WebSocketEventListener {

    private final SimpMessagingTemplate messagingTemplate;

    // sessionId -> username
    private final ConcurrentHashMap<String, String> sessionUserMap = new ConcurrentHashMap<>();

    // set of online usernames
    private final Set<String> onlineUsers = Collections.newSetFromMap(new ConcurrentHashMap<>());

    public WebSocketEventListener(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    @EventListener
    public void handleWebSocketConnect(SessionConnectEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = accessor.getSessionId();
        String username = accessor.getFirstNativeHeader("username");

        if (username != null && sessionId != null) {
            sessionUserMap.put(sessionId, username);
            onlineUsers.add(username);

            // Broadcast that user came online
            Message joinMessage = new Message(username, username + " joined the chat", "JOIN");
            messagingTemplate.convertAndSend("/topic/channel1", joinMessage);
        }
    }

    @EventListener
    public void handleWebSocketDisconnect(SessionDisconnectEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        String sessionId = accessor.getSessionId();
        String username = sessionUserMap.remove(sessionId);

        if (username != null) {
            onlineUsers.remove(username);

            // Broadcast that user went offline
            Message leaveMessage = new Message(username, username + " left the chat", "LEAVE");
            messagingTemplate.convertAndSend("/topic/channel1", leaveMessage);
        }
    }

    public Set<String> getOnlineUsers() {
        return Collections.unmodifiableSet(onlineUsers);
    }
}
