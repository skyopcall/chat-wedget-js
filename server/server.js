const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');

// 공용 모듈 import
const { CHAT_EVENTS, CHAT_STATUS, MESSAGE_TYPES, AUTO_END_TIMEOUT } = require('../shared/constants');
const { generateChatId, saveChatLog, validateMessage, sanitizeText } = require('../shared/utils');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

// 정적 파일 제공 (위젯 파일)
app.use('/widget', express.static(path.join(__dirname, '../widget')));

// 채팅 데이터 저장소 (메모리)
const chats = new Map();
const adminSockets = new Set();
const chatTimers = new Map(); // 자동 종료 타이머

// 채팅 클래스
class Chat {
    constructor(id) {
        this.id = id;
        this.status = CHAT_STATUS.WAITING;
        this.messages = [];
        this.userSocket = null;
        this.adminSocket = null;
        this.createdAt = new Date();
        this.endedAt = null;
    }

    addMessage(type, text, socketId = null) {
        const message = {
            id: Date.now() + Math.random(),
            type,
            text: sanitizeText(text),
            timestamp: new Date(),
            socketId
        };
        this.messages.push(message);
        return message;
    }

    endChat() {
        this.status = CHAT_STATUS.ENDED;
        this.endedAt = new Date();

        // 채팅 로그 저장
        const logPath = saveChatLog(this.id, this.messages, path.join(__dirname, 'chat-logs'));

        // 자동 종료 타이머 제거
        if (chatTimers.has(this.id)) {
            clearTimeout(chatTimers.get(this.id));
            chatTimers.delete(this.id);
        }

        return logPath;
    }
}

// 자동 종료 타이머 설정
function setAutoEndTimer(chatId) {
    // 기존 타이머가 있으면 제거
    if (chatTimers.has(chatId)) {
        clearTimeout(chatTimers.get(chatId));
    }

    // 새 타이머 설정
    const timer = setTimeout(() => {
        const chat = chats.get(chatId);
        if (chat && chat.status === CHAT_STATUS.ACTIVE) {
            console.log(`채팅 자동 종료: ${chatId}`);

            // 시스템 메시지 추가
            chat.addMessage(MESSAGE_TYPES.SYSTEM, '채팅이 자동으로 종료되었습니다.');

            // 관리자가 채팅에서 나가기
            socket.on('admin_leave_chat', (data) => {
                const { chatId } = data;
                const chat = chats.get(chatId);

                if (chat && chat.adminSocket && chat.adminSocket.id === socket.id) {
                    console.log(`관리자가 채팅에서 나감: ${chatId}`);
                    chat.adminSocket = null;
                    if (chat.status === CHAT_STATUS.ACTIVE && chat.userSocket) {
                        chat.status = CHAT_STATUS.WAITING;
                    }
                    socket.leave(chatId);
                }
            });

            // 채팅 종료
            chat.endChat();

            // 클라이언트들에게 알림
            if (chat.userSocket) {
                chat.userSocket.emit(CHAT_EVENTS.CHAT_END, {
                    reason: 'timeout',
                    message: '20분간 활동이 없어 채팅이 종료되었습니다.'
                });
            }

            // 모든 관리자에게 알림
            adminSockets.forEach(socket => {
                socket.emit(CHAT_EVENTS.CHAT_END, { chatId, reason: 'timeout' });
                socket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
            });
        }
        chatTimers.delete(chatId);
    }, AUTO_END_TIMEOUT);

    chatTimers.set(chatId, timer);
}

// 채팅 목록용 포맷팅
function formatChatForList(chat) {
    return {
        id: chat.id,
        status: chat.status,
        messageCount: chat.messages.length,
        createdAt: chat.createdAt,
        endedAt: chat.endedAt,
        lastMessage: chat.messages.length > 0 ? {
            ...chat.messages[chat.messages.length - 1],
            // 시간 정보 확인
            timestamp: chat.messages[chat.messages.length - 1].timestamp
        } : null
    };
}

// Socket.IO 연결 처리
io.on('connection', (socket) => {
    console.log('새 소켓 연결:', socket.id);

    // 사용자 채팅 참여
    socket.on(CHAT_EVENTS.USER_JOIN, (data) => {
        const chatId = generateChatId();
        const chat = new Chat(chatId);
        chat.userSocket = socket;
        chat.addMessage(MESSAGE_TYPES.SYSTEM, '채팅이 시작되었습니다.');

        chats.set(chatId, chat);
        socket.join(chatId);

        console.log(`사용자 채팅 시작: ${chatId}`);

        // 사용자에게 채팅 ID 전송
        socket.emit(CHAT_EVENTS.USER_JOIN, { chatId, status: chat.status });

        // 관리자들에게 새 채팅 알림
        adminSockets.forEach(adminSocket => {
            adminSocket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        });
    });

    // 사용자 메시지
    socket.on(CHAT_EVENTS.USER_MESSAGE, (data) => {
        const { chatId, message } = data;
        const chat = chats.get(chatId);

        if (!chat || chat.status === CHAT_STATUS.ENDED || !validateMessage({ text: message })) {
            socket.emit('error', { message: '잘못된 요청입니다.' });
            return;
        }

        const messageObj = chat.addMessage(MESSAGE_TYPES.USER, message, socket.id);

        // 관리자에게 메시지 전송
        if (chat.adminSocket) {
            chat.adminSocket.emit(CHAT_EVENTS.USER_MESSAGE, { chatId, message: messageObj });
        }

        // 모든 관리자에게 채팅 목록 업데이트
        adminSockets.forEach(adminSocket => {
            adminSocket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        });

        console.log(`사용자 메시지 [${chatId}]: ${message}`);
    });

    // 관리자 로그인
    socket.on(CHAT_EVENTS.ADMIN_JOIN, () => {
        adminSockets.add(socket);
        socket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        console.log('관리자 연결:', socket.id);
    });

    // 관리자가 특정 채팅에 참여
    socket.on('admin_join_chat', (data) => {
        const { chatId } = data;
        const chat = chats.get(chatId);

        if (!chat || chat.status === CHAT_STATUS.ENDED) {
            socket.emit('error', { message: '존재하지 않는 채팅입니다.' });
            return;
        }

        chat.adminSocket = socket;
        chat.status = CHAT_STATUS.ACTIVE;
        socket.join(chatId);

        // 채팅 히스토리 전송
        socket.emit(CHAT_EVENTS.CHAT_HISTORY, {
            chatId,
            messages: chat.messages,
            status: chat.status
        });

        // 사용자에게 관리자 참여 알림
        if (chat.userSocket) {
            chat.userSocket.emit('admin_joined', { message: '관리자가 채팅에 참여했습니다.' });
        }

        console.log(`관리자가 채팅 참여: ${chatId}`);

        // 모든 관리자에게 채팅 목록 업데이트
        adminSockets.forEach(adminSocket => {
            adminSocket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        });
    });

    // 관리자 메시지
    socket.on(CHAT_EVENTS.ADMIN_MESSAGE, (data) => {
        const { chatId, message } = data;
        const chat = chats.get(chatId);

        if (!chat || chat.status === CHAT_STATUS.ENDED || !validateMessage({ text: message })) {
            socket.emit('error', { message: '잘못된 요청입니다.' });
            return;
        }

        const messageObj = chat.addMessage(MESSAGE_TYPES.ADMIN, message, socket.id);

        // 사용자에게 메시지 전송
        if (chat.userSocket) {
            chat.userSocket.emit(CHAT_EVENTS.ADMIN_MESSAGE, { message: messageObj });
        }

        // 다른 관리자들에게도 전송
        adminSockets.forEach(adminSocket => {
            if (adminSocket.id !== socket.id) {
                adminSocket.emit(CHAT_EVENTS.ADMIN_MESSAGE, { chatId, message: messageObj });
            }
            adminSocket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        });

        // 관리자 메시지 후 자동 종료 타이머 리셋
        setAutoEndTimer(chatId);

        console.log(`관리자 메시지 [${chatId}]: ${message}`);
    });

    // 채팅 종료
    socket.on(CHAT_EVENTS.CHAT_END, (data) => {
        const { chatId } = data;
        const chat = chats.get(chatId);

        if (!chat || chat.status === CHAT_STATUS.ENDED) {
            return;
        }

        chat.addMessage(MESSAGE_TYPES.SYSTEM, '관리자가 채팅을 종료했습니다.');
        const logPath = chat.endChat();

        // 사용자에게 종료 알림
        if (chat.userSocket) {
            chat.userSocket.emit(CHAT_EVENTS.CHAT_END, {
                reason: 'admin',
                message: '관리자가 채팅을 종료했습니다.'
            });
        }

        // 모든 관리자에게 알림
        adminSockets.forEach(adminSocket => {
            adminSocket.emit(CHAT_EVENTS.CHAT_END, { chatId, reason: 'admin' });
            adminSocket.emit(CHAT_EVENTS.CHAT_LIST, Array.from(chats.values()).map(formatChatForList));
        });

        console.log(`채팅 종료: ${chatId}, 로그 파일: ${logPath}`);
    });

    // 연결 해제
    socket.on('disconnect', () => {
        console.log('소켓 연결 해제:', socket.id);

        // 관리자 소켓 제거
        adminSockets.delete(socket);

        // 해당 소켓이 참여한 채팅 찾기
        for (const [chatId, chat] of chats.entries()) {
            if (chat.userSocket && chat.userSocket.id === socket.id) {
                console.log(`사용자 연결 해제로 채팅 대기: ${chatId}`);
                chat.userSocket = null;
            }

            if (chat.adminSocket && chat.adminSocket.id === socket.id) {
                console.log(`관리자 연결 해제: ${chatId}`);
                chat.adminSocket = null;
                if (chat.status === CHAT_STATUS.ACTIVE) {
                    chat.status = CHAT_STATUS.WAITING;
                }
            }
        }
    });
});

// REST API
app.get('/api/widget', (req, res) => {
    res.sendFile(path.join(__dirname, '../widget/chat-widget.js'));
});

app.get('/api/chats', (req, res) => {
    const chatList = Array.from(chats.values()).map(formatChatForList);
    res.json(chatList);
});

app.get('/api/chat/:chatId', (req, res) => {
    const chat = chats.get(req.params.chatId);
    if (!chat) {
        return res.status(404).json({ error: '채팅을 찾을 수 없습니다.' });
    }

    res.json({
        id: chat.id,
        status: chat.status,
        messages: chat.messages,
        createdAt: chat.createdAt,
        endedAt: chat.endedAt
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
    console.log(`위젯 URL: http://localhost:${PORT}/widget/chat-widget.js`);
});