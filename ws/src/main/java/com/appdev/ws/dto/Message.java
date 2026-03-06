package com.appdev.ws.dto;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public class Message {

    private String messageId;
    private String sender;
    private String content;
    private String type; // CHAT, JOIN, LEAVE, FILE, TYPING, REACTION, EDIT, DELETE, READ_RECEIPT
    private String fileUrl; // for uploaded files
    private String fileName; // display name
    private LocalDateTime timestamp;
    private Map<String, Set<String>> reactions; // emoji -> set of usernames
    private String status; // SENT, DELIVERED, SEEN
    private boolean edited;
    private Message replyTo;

    public Message() {
        this.messageId = UUID.randomUUID().toString();
        this.timestamp = LocalDateTime.now();
        this.reactions = new HashMap<>();
        this.status = "SENT";
        this.edited = false;
    }

    public Message(String sender, String content, String type) {
        this.messageId = UUID.randomUUID().toString();
        this.sender = sender;
        this.content = content;
        this.type = type;
        this.timestamp = LocalDateTime.now();
        this.reactions = new HashMap<>();
        this.status = "SENT";
        this.edited = false;
    }

    public Message(String sender, String content, String type, String fileUrl, String fileName) {
        this.messageId = UUID.randomUUID().toString();
        this.sender = sender;
        this.content = content;
        this.type = type;
        this.fileUrl = fileUrl;
        this.fileName = fileName;
        this.timestamp = LocalDateTime.now();
        this.reactions = new HashMap<>();
        this.status = "SENT";
        this.edited = false;
    }

    // =========================
    // Getters and Setters
    // =========================

    public String getMessageId() {
        return messageId;
    }

    public void setMessageId(String messageId) {
        this.messageId = messageId;
    }

    public String getSender() {
        return sender;
    }

    public void setSender(String sender) {
        this.sender = sender;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getFileUrl() {
        return fileUrl;
    }

    public void setFileUrl(String fileUrl) {
        this.fileUrl = fileUrl;
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName;
    }

    public LocalDateTime getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(LocalDateTime timestamp) {
        this.timestamp = timestamp;
    }

    public Map<String, Set<String>> getReactions() {
        return reactions;
    }

    public void setReactions(Map<String, Set<String>> reactions) {
        this.reactions = reactions;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public boolean isEdited() {
        return edited;
    }

    public void setEdited(boolean edited) {
        this.edited = edited;
    }

    public Message getReplyTo() {
        return replyTo;
    }

    public void setReplyTo(Message replyTo) {
        this.replyTo = replyTo;
    }
}