import { useEffect, useState, useCallback } from 'react';
import io, { Socket } from 'socket.io-client';
import { v4 as uuidv4 } from 'uuid';

interface Message {
  id: string;
  user: string;
  text: string;
  timestamp: Date;
  roomId?: string;
  system?: boolean;
}

const debounce = (func: Function, delay: number) => {
  let timeoutId: NodeJS.Timeout;
  return (...args: any[]) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      func(...args);
    }, delay);
  }
}

export const useSocket = (username: string) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [users, setUsers] = useState<string[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);

  const stopTypingImmediately = useCallback(() => {
    if (socket) {
      socket.emit('stop typing', username);
    }
  }, [socket, username]);

  const debouncedSendTypingStatus = useCallback(
    debounce((isTyping: boolean) => {
      if (socket) {
        socket.emit(isTyping ? 'typing' : 'stop typing', username);
      }
    }, 300),
    [socket, username]
  );

  const addSystemMessage = useCallback((text: string, roomId?: string) => {
    setMessages((prevMessages) => [
      ...prevMessages,
      {
        id: uuidv4(),
        user: 'System',
        text,
        timestamp: new Date(),
        roomId,
        system: true,
      },
    ]);
  }, []);

  useEffect(() => {
    const socketIo = io();

    socketIo.on('connect', () => {
      setIsConnected(true);
      socketIo.emit('user joined', username);
    });

    socketIo.on('disconnect', () => {
      setIsConnected(false);
    });

    socketIo.on('chat message', (msg: Message) => {
      setMessages((prevMessages) => [...prevMessages, msg]);
    });

    socketIo.on('update users', (updatedUsers: string[]) => {
      setUsers(updatedUsers);
    });

    socketIo.on('user joined', (joinedUsername: string) => {
      addSystemMessage(`${joinedUsername} has joined the chat.`);
    });

    socketIo.on('user left', (leftUsername: string) => {
      addSystemMessage(`${leftUsername} has left the chat.`);
    });

    socketIo.on('user typing', (typingUsername: string) => {
      setTypingUsers(prev => Array.from(new Set([...prev, typingUsername])));
    });

    socketIo.on('user stop typing', (typingUsername: string) => {
      setTypingUsers(prev => prev.filter(user => user !== typingUsername));
    });

    setSocket(socketIo);

    return () => {
      socketIo.disconnect();
    };
  }, [username, addSystemMessage]);

  const sendMessage = (text: string) => {
    if (socket) {
      const message: Message = {
        id: uuidv4(),
        user: username,
        text,
        timestamp: new Date(),
      };
      socket.emit('chat message', message);
    }
  };

  const sendTypingStatus = (isTyping: boolean) => {
    if (socket) {
      socket.emit(isTyping ? 'typing' : 'stop typing', username);
    }
  };

  return { isConnected, messages, sendMessage, users, typingUsers, debouncedSendTypingStatus, stopTypingImmediately };
}

