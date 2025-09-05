import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';

// 공용 모듈 import (실제로는 상대 경로로 조정 필요)
const CHAT_EVENTS = {
    USER_JOIN: 'user_join',
    USER_MESSAGE: 'user_message',
    ADMIN_MESSAGE: 'admin_message',
    CHAT_END: 'chat_end',
    ADMIN_JOIN: 'admin_join',
    ADMIN_LEAVE: 'admin_leave',
    CHAT_LIST: 'chat_list',
    CHAT_HISTORY: 'chat_history'
};

const CHAT_STATUS = {
    WAITING: 'waiting',
    ACTIVE: 'active',
    ENDED: 'ended'
};

const MESSAGE_TYPES = {
    USER: 'user',
    ADMIN: 'admin',
    SYSTEM: 'system'
};

const SERVER_URL = 'http://localhost:3001';

function App() {
    const [socket, setSocket] = useState(null);
    const [chatList, setChatList] = useState([]);
    const [selectedChat, setSelectedChat] = useState(null);
    const [currentChatId, setCurrentChatId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [messageInput, setMessageInput] = useState('');
    const [isConnected, setIsConnected] = useState(false);
    const messagesEndRef = useRef(null);

    // 소켓 연결
    useEffect(() => {
        const newSocket = io(SERVER_URL);
        setSocket(newSocket);

        newSocket.on('connect', () => {
            console.log('관리자 소켓 연결됨');
            setIsConnected(true);
            // 관리자로 로그인
            newSocket.emit(CHAT_EVENTS.ADMIN_JOIN);
        });

        newSocket.on('disconnect', () => {
            console.log('관리자 소켓 연결 해제됨');
            setIsConnected(false);
        });

        newSocket.on(CHAT_EVENTS.CHAT_LIST, (chats) => {
            setChatList(chats.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
        });

        newSocket.on(CHAT_EVENTS.CHAT_HISTORY, (data) => {
            setMessages(data.messages);
            setSelectedChat(prev => prev ? {...prev, status: data.status} : null);
        });

        newSocket.on(CHAT_EVENTS.USER_MESSAGE, (data) => {
            if (data.chatId === currentChatId) {
                setMessages(prev => [...prev, data.message]);
            }
        });

        newSocket.on(CHAT_EVENTS.ADMIN_MESSAGE, (data) => {
            if (data.chatId === currentChatId) {
                setMessages(prev => [...prev, data.message]);
            }
        });

        newSocket.on(CHAT_EVENTS.CHAT_END, (data) => {
            if (data.chatId === currentChatId) {
                setMessages(prev => [...prev, {
                    id: Date.now(),
                    type: MESSAGE_TYPES.SYSTEM,
                    text: '채팅이 종료되었습니다.',
                    timestamp: new Date()
                }]);
                setSelectedChat(prev => prev ? {...prev, status: CHAT_STATUS.ENDED} : null);
            }
        });

        newSocket.on('error', (data) => {
            alert('오류: ' + data.message);
        });

        return () => newSocket.close();
    }, [currentChatId]);

    // 메시지 스크롤
    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const joinChat = (chat) => {
        if (!socket || chat.status === CHAT_STATUS.ENDED) return;

        setSelectedChat(chat);
        setCurrentChatId(chat.id);
        setMessages([]);

        socket.emit('admin_join_chat', { chatId: chat.id });
    };

    const sendMessage = () => {
        if (!messageInput.trim() || !socket || !currentChatId ||
            !selectedChat || selectedChat.status === CHAT_STATUS.ENDED) {
            return;
        }

        socket.emit(CHAT_EVENTS.ADMIN_MESSAGE, {
            chatId: currentChatId,
            message: messageInput.trim()
        });

        setMessageInput('');
    };

    const endChat = () => {
        if (!socket || !currentChatId) return;

        if (window.confirm('채팅을 종료하시겠습니까?')) {
            socket.emit(CHAT_EVENTS.CHAT_END, { chatId: currentChatId });
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case CHAT_STATUS.WAITING: return '#fd7e14';
            case CHAT_STATUS.ACTIVE: return '#28a745';
            case CHAT_STATUS.ENDED: return '#6c757d';
            default: return '#6c757d';
        }
    };

    const getStatusText = (status) => {
        switch (status) {
            case CHAT_STATUS.WAITING: return '대기중';
            case CHAT_STATUS.ACTIVE: return '진행중';
            case CHAT_STATUS.ENDED: return '종료됨';
            default: return '알 수 없음';
        }
    };

    const formatTime = (timestamp) => {
        return new Date(timestamp).toLocaleString('ko-KR', {
            month: 'numeric',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getMessageTime = (timestamp) => {
        return new Date(timestamp).toLocaleTimeString('ko-KR', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    return (
        <div style={styles.container}>
            {/* 헤더 */}
            <div style={styles.header}>
                <h1 style={styles.title}>채팅 관리자</h1>
                <div style={{
                    ...styles.connectionStatus,
                    backgroundColor: isConnected ? '#28a745' : '#dc3545'
                }}>
                    {isConnected ? '연결됨' : '연결 안됨'}
                </div>
            </div>

            <div style={styles.main}>
                {/* 채팅 목록 */}
                <div style={styles.sidebar}>
                    <div style={styles.sidebarHeader}>
                        <h3>채팅 목록 ({chatList.length})</h3>
                    </div>

                    <div style={styles.chatList}>
                        {chatList.length === 0 ? (
                            <div style={styles.emptyMessage}>
                                진행 중인 채팅이 없습니다
                            </div>
                        ) : (
                            chatList.map(chat => (
                                <div
                                    key={chat.id}
                                    style={{
                                        ...styles.chatItem,
                                        backgroundColor: selectedChat?.id === chat.id ? '#e3f2fd' : 'white'
                                    }}
                                    onClick={() => joinChat(chat)}
                                >
                                    <div style={styles.chatItemHeader}>
                    <span style={styles.chatId}>
                      {chat.id.split('_')[2]}
                    </span>
                                        <span style={{
                                            ...styles.status,
                                            color: getStatusColor(chat.status)
                                        }}>
                      {getStatusText(chat.status)}
                    </span>
                                    </div>

                                    <div style={styles.chatItemInfo}>
                                        <div>메시지: {chat.messageCount}개</div>
                                        <div style={styles.chatTime}>
                                            {formatTime(chat.createdAt)}
                                        </div>
                                    </div>

                                    {chat.lastMessage && (
                                        <div style={styles.lastMessage}>
                                            {chat.lastMessage.text.substring(0, 30)}
                                            {chat.lastMessage.text.length > 30 ? '...' : ''}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* 채팅 영역 */}
                <div style={styles.chatArea}>
                    {selectedChat ? (
                        <>
                            {/* 채팅 헤더 */}
                            <div style={styles.chatHeader}>
                                <div>
                                    <h3>채팅 ID: {selectedChat.id.split('_')[2]}</h3>
                                    <span style={{
                                        color: getStatusColor(selectedChat.status),
                                        fontWeight: 'bold'
                                    }}>
                    {getStatusText(selectedChat.status)}
                  </span>
                                </div>

                                {selectedChat.status !== CHAT_STATUS.ENDED && (
                                    <button
                                        style={styles.endButton}
                                        onClick={endChat}
                                    >
                                        채팅 종료
                                    </button>
                                )}
                            </div>

                            {/* 메시지 영역 */}
                            <div style={styles.messageArea}>
                                {messages.map((message) => (
                                    <div
                                        key={message.id}
                                        style={{
                                            ...styles.messageWrapper,
                                            justifyContent: message.type === MESSAGE_TYPES.ADMIN ? 'flex-end' :
                                                message.type === MESSAGE_TYPES.SYSTEM ? 'center' : 'flex-start'
                                        }}
                                    >
                                        <div style={{
                                            ...styles.message,
                                            ...styles[`message${message.type.charAt(0).toUpperCase() + message.type.slice(1)}`]
                                        }}>
                                            <div>{message.text}</div>
                                            <div style={styles.messageTime}>
                                                {getMessageTime(message.timestamp)}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* 입력 영역 */}
                            {selectedChat.status !== CHAT_STATUS.ENDED && (
                                <div style={styles.inputArea}>
                                    <div style={styles.inputGroup}>
                    <textarea
                        style={styles.messageInput}
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="메시지를 입력하세요..."
                        rows={2}
                    />
                                        <button
                                            style={{
                                                ...styles.sendButton,
                                                opacity: messageInput.trim() ? 1 : 0.5
                                            }}
                                            onClick={sendMessage}
                                            disabled={!messageInput.trim()}
                                        >
                                            전송
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        <div style={styles.emptyChat}>
                            <h3>채팅을 선택해주세요</h3>
                            <p>왼쪽 목록에서 채팅을 클릭하면 대화를 시작할 수 있습니다.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// 스타일 정의
const styles = {
    container: {
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    },
    header: {
        height: '60px',
        backgroundColor: '#667eea',
        color: 'white',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 20px',
        boxShadow: '0 2px 4px rgba(0,0,0,0.1)'
    },
    title: {
        margin: 0,
        fontSize: '20px'
    },
    connectionStatus: {
        padding: '4px 12px',
        borderRadius: '12px',
        fontSize: '14px',
        color: 'white',
        fontWeight: 'bold'
    },
    main: {
        flex: 1,
        display: 'flex',
        overflow: 'hidden'
    },
    sidebar: {
        width: '300px',
        backgroundColor: '#f8f9fa',
        borderRight: '1px solid #e9ecef',
        display: 'flex',
        flexDirection: 'column'
    },
    sidebarHeader: {
        padding: '20px',
        borderBottom: '1px solid #e9ecef'
    },
    chatList: {
        flex: 1,
        overflow: 'auto'
    },
    emptyMessage: {
        padding: '40px 20px',
        textAlign: 'center',
        color: '#6c757d'
    },
    chatItem: {
        padding: '15px 20px',
        borderBottom: '1px solid #e9ecef',
        cursor: 'pointer',
        transition: 'background-color 0.2s'
    },
    chatItemHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '8px'
    },
    chatId: {
        fontWeight: 'bold',
        fontSize: '14px'
    },
    status: {
        fontSize: '12px',
        fontWeight: 'bold'
    },
    chatItemInfo: {
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: '12px',
        color: '#6c757d',
        marginBottom: '4px'
    },
    chatTime: {
        fontSize: '11px'
    },
    lastMessage: {
        fontSize: '12px',
        color: '#495057',
        fontStyle: 'italic'
    },
    chatArea: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'white'
    },
    chatHeader: {
        padding: '20px',
        borderBottom: '1px solid #e9ecef',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
    },
    endButton: {
        backgroundColor: '#dc3545',
        color: 'white',
        border: 'none',
        padding: '8px 16px',
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: '14px'
    },
    messageArea: {
        flex: 1,
        padding: '20px',
        overflow: 'auto',
        backgroundColor: '#f8f9fa'
    },
    messageWrapper: {
        display: 'flex',
        marginBottom: '12px'
    },
    message: {
        maxWidth: '70%',
        padding: '8px 12px',
        borderRadius: '12px',
        fontSize: '14px',
        lineHeight: '1.4'
    },
    messageUser: {
        backgroundColor: '#e3f2fd',
        color: '#1976d2',
        borderBottomLeftRadius: '4px'
    },
    messageAdmin: {
        backgroundColor: '#667eea',
        color: 'white',
        borderBottomRightRadius: '4px'
    },
    messageSystem: {
        backgroundColor: '#fff3cd',
        color: '#856404',
        textAlign: 'center',
        fontStyle: 'italic',
        fontSize: '12px'
    },
    messageTime: {
        fontSize: '11px',
        opacity: 0.7,
        marginTop: '4px'
    },
    messageText: {
        wordBreak: 'break-word',
        whiteSpace: 'pre-wrap'
    },
    emptyMessages: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#6c757d',
        textAlign: 'center'
    },
    inputArea: {
        padding: '20px',
        borderTop: '1px solid #e9ecef',
        backgroundColor: 'white'
    },
    inputGroup: {
        display: 'flex',
        gap: '10px',
        alignItems: 'flex-end'
    },
    messageInput: {
        flex: 1,
        border: '1px solid #ced4da',
        borderRadius: '8px',
        padding: '10px',
        fontSize: '14px',
        resize: 'none',
        outline: 'none'
    },
    sendButton: {
        backgroundColor: '#667eea',
        color: 'white',
        border: 'none',
        padding: '10px 20px',
        borderRadius: '8px',
        cursor: 'pointer',
        fontSize: '14px',
        whiteSpace: 'nowrap'
    },
    emptyChat: {
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#6c757d'
    }
};

export default App;