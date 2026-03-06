package com.appdev.ws.service;

import com.appdev.ws.dto.Message;
import org.springframework.stereotype.Component;

import java.util.concurrent.ConcurrentHashMap;

@Component
public class MessageStore {

    private final ConcurrentHashMap<String, Message> messages = new ConcurrentHashMap<>();

    public void save(Message message) {
        if (message.getMessageId() != null) {
            messages.put(message.getMessageId(), message);
        }
    }

    public Message findById(String messageId) {
        return messages.get(messageId);
    }

    public void delete(String messageId) {
        messages.remove(messageId);
    }
}
