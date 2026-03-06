package com.appdev.ws.controllers;

import com.appdev.ws.dto.Message;
import com.appdev.ws.service.MessageStore;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Controller
public class ChatController {

    private final MessageStore messageStore;
    private final SimpMessagingTemplate messagingTemplate;

    public ChatController(MessageStore messageStore, SimpMessagingTemplate messagingTemplate) {
        this.messageStore = messageStore;
        this.messagingTemplate = messagingTemplate;
    }

    // ==============================
    // SEND MESSAGE (CHAT / FILE)
    // ==============================
    @MessageMapping("/send")
    @SendTo("/topic/channel1")
    public Message handleMessage(Message message) {
        // If this message is a reply, hydrate the reply target from the store
        if (message.getReplyTo() != null && message.getReplyTo().getMessageId() != null) {
            Message original = messageStore.findById(message.getReplyTo().getMessageId());
            if (original != null) {
                Message snapshot = new Message();
                snapshot.setMessageId(original.getMessageId());
                snapshot.setSender(original.getSender());
                snapshot.setContent(original.getContent());
                snapshot.setType(original.getType());
                snapshot.setFileUrl(original.getFileUrl());
                snapshot.setFileName(original.getFileName());
                message.setReplyTo(snapshot);
            }
        }

        if (message.getTimestamp() == null) {
            message.setTimestamp(LocalDateTime.now());
        }
        message.setStatus("SENT");
        messageStore.save(message);
        return message;
    }

    // ==============================
    // TYPING INDICATOR
    // ==============================
    @MessageMapping("/typing")
    @SendTo("/topic/channel1")
    public Message handleTyping(Message message) {
        message.setType("TYPING");
        return message;
    }

    // ==============================
    // EMOJI REACTION (toggle)
    // ==============================
    @MessageMapping("/react")
    public void handleReaction(Message incoming) {
        String messageId = incoming.getMessageId();
        String emoji = incoming.getContent(); // emoji character
        String user = incoming.getSender();

        Message stored = messageStore.findById(messageId);
        if (stored == null)
            return;

        // Toggle reaction
        stored.getReactions().computeIfAbsent(emoji, k -> new HashSet<>());
        Set<String> users = stored.getReactions().get(emoji);
        if (users.contains(user)) {
            users.remove(user);
            if (users.isEmpty()) {
                stored.getReactions().remove(emoji);
            }
        } else {
            users.add(user);
        }

        // Broadcast updated message
        Message response = new Message();
        response.setMessageId(messageId);
        response.setType("REACTION");
        response.setReactions(stored.getReactions());
        response.setSender(user);
        response.setContent(emoji);
        messagingTemplate.convertAndSend("/topic/channel1", response);
    }

    // ==============================
    // EDIT MESSAGE
    // ==============================
    @MessageMapping("/edit")
    public void handleEdit(Message incoming) {
        String messageId = incoming.getMessageId();
        Message stored = messageStore.findById(messageId);
        if (stored == null)
            return;

        // Only the original sender can edit
        if (!stored.getSender().equals(incoming.getSender()))
            return;

        stored.setContent(incoming.getContent());
        stored.setEdited(true);

        // Broadcast the edit
        Message response = new Message();
        response.setMessageId(messageId);
        response.setType("EDIT");
        response.setSender(incoming.getSender());
        response.setContent(incoming.getContent());
        response.setEdited(true);
        response.setTimestamp(stored.getTimestamp());
        messagingTemplate.convertAndSend("/topic/channel1", response);
    }

    // ==============================
    // DELETE MESSAGE
    // ==============================
    @MessageMapping("/delete")
    public void handleDelete(Message incoming) {
        String messageId = incoming.getMessageId();
        Message stored = messageStore.findById(messageId);
        if (stored == null)
            return;

        // Only the original sender can delete
        if (!stored.getSender().equals(incoming.getSender()))
            return;

        messageStore.delete(messageId);

        // Broadcast the deletion
        Message response = new Message();
        response.setMessageId(messageId);
        response.setType("DELETE");
        response.setSender(incoming.getSender());
        messagingTemplate.convertAndSend("/topic/channel1", response);
    }

    // ==============================
    // READ RECEIPT
    // ==============================
    @MessageMapping("/read")
    public void handleReadReceipt(Message incoming) {
        String messageId = incoming.getMessageId();
        Message stored = messageStore.findById(messageId);
        if (stored == null)
            return;

        stored.setStatus("SEEN");

        // Broadcast the read receipt
        Message response = new Message();
        response.setMessageId(messageId);
        response.setType("READ_RECEIPT");
        response.setSender(incoming.getSender()); // who read it
        response.setStatus("SEEN");
        messagingTemplate.convertAndSend("/topic/channel1", response);
    }
}