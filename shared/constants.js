// 공용 상수 정의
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

// 20분 = 20 * 60 * 1000 ms
const AUTO_END_TIMEOUT = 20 * 60 * 1000;

module.exports = {
    CHAT_EVENTS,
    CHAT_STATUS,
    MESSAGE_TYPES,
    AUTO_END_TIMEOUT
};