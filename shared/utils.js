// 공용 유틸리티 함수들
const fs = require('fs');
const path = require('path');

// 채팅ID 생성 함수
function generateChatId() {
    return 'chat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
}

// 현재 시간을 포맷팅하는 함수
function formatTime(date = new Date()) {
    return date.toISOString().replace(/[:.]/g, '-').slice(0, -5);
}

// 채팅 로그를 파일에 저장하는 함수
function saveChatLog(chatId, messages, logDir = './chat-logs') {
    try {
        // 로그 디렉토리가 없으면 생성
        if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
        }

        const timestamp = formatTime();
        const filename = `${chatId}_${timestamp}.txt`;
        const filepath = path.join(logDir, filename);

        // 채팅 로그 내용 생성
        let logContent = `채팅 ID: ${chatId}\n`;
        logContent += `종료 시간: ${new Date().toLocaleString('ko-KR')}\n`;
        logContent += '=' * 50 + '\n\n';

        messages.forEach((message, index) => {
            const time = new Date(message.timestamp).toLocaleString('ko-KR');
            const sender = message.type === 'user' ? '사용자' :
                message.type === 'admin' ? '관리자' : '시스템';

            logContent += `[${time}] ${sender}: ${message.text}\n`;
        });

        // 파일에 저장
        fs.writeFileSync(filepath, logContent, 'utf8');
        console.log(`채팅 로그 저장됨: ${filepath}`);

        return filepath;
    } catch (error) {
        console.error('채팅 로그 저장 실패:', error);
        return null;
    }
}

// 메시지 유효성 검사
function validateMessage(message) {
    return message &&
        typeof message.text === 'string' &&
        message.text.trim().length > 0 &&
        message.text.length <= 1000; // 최대 1000자 제한
}

// HTML 태그 제거 (XSS 방지)
function sanitizeText(text) {
    return text.replace(/<[^>]*>/g, '').trim();
}

module.exports = {
    generateChatId,
    formatTime,
    saveChatLog,
    validateMessage,
    sanitizeText
};