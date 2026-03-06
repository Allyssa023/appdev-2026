import { useState, useEffect } from "react";
import SockJs from "sockjs-client";
import { Client } from "@stomp/stompjs";

const WebSocketClient = () => {
    const [messages, setMessages] = useState([]);
    
    useEffect(() => {
        const client = new Client({
            webSocketFactory: () => new SockJs("http://localhost:8080/ws"),
            onConnect: () => {
                client.subscribe("/topic/channel1", (message) => {
                    const body = JSON.parse(message.body); 
                    setMessages((prev) => [...prev, body]);  
                });
            },

            onDisconnect: () => {
                console.log("Disconnected from WebSocket server");
            }
        });

        client.activate();
        return () => {
            client.deactivate();
        };


    }, []);    
    return <div>
        {messages.length === 0 ? (<p>No messages...</p>) : messages.map((m, i) => (<p key={i}>{m.content}</p>))}
    </div>
}

export default WebSocketClient;