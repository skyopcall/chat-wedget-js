(function() {
    'use strict';

    // 설정
    const CONFIG = {
        serverUrl: 'http://localhost:3001',
        title: '고객 상담',
        welcomeMessage: '안녕하세요! 궁금한 것이 있으시면 언제든 문의해주세요.',
        placeholder: '메시지를 입력하세요...'
    };

    // 전역 변수
    let socket = null;
    let chatId = null;
    let isConnected = false;
    let currentStatus = 'waiting';

    // CSS 로드
    function loadCSS() {
        if (document.getElementById('chat-widget-styles')) return;

        const link = document.createElement('link');
        link.id = 'chat-widget-styles';
        link.rel = 'stylesheet';
        link.href = CONFIG.serverUrl + '/widget/chat-widget.css';
        document.head.appendChild(link);
    }

    // 위젯 HTML 생성
    function createWidgetHTML() {
        return `
      <div class="chat-widget-container">
        <!-- 채팅 버튼 -->
        <button class="chat-widget-button" id="chat-widget-toggle">
          <svg viewBox="0 0 24 24">
            <path d="M20 2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h4l4 4 4-4h4c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/>
          </svg>
        </button>

        <!-- 채팅창 -->
        <div class="chat-widget-window" id="chat-widget-window">
          <!-- 헤더 -->
          <div class="chat-widget-header">
            <div class="chat-widget-title">${CONFIG.title}</div>
            <button class="chat-widget-close" id="chat-widget-close">×</button>
          </div>

          <!-- 상태 표시 -->
          <div class="chat-widget-status" id="chat-widget-status">
            연결 중...
          </div>

          <!-- 메시지 영역 -->
          <div class="chat-widget-messages" id="chat-widget-messages">
            <div class="chat-message system">
              ${CONFIG.welcomeMessage}
            </div>
          </div>

          <!-- 입력 영역 -->
          <div class="chat-widget-input-area">
            <div class="chat-widget-input-group">
              <textarea 
                class="chat-widget-input" 
                id="chat-widget-input" 
                placeholder="${CONFIG.placeholder}"
                rows="1"
              ></textarea>
              <button class="chat-widget-send" id="chat-widget-send" disabled>
                <svg viewBox="0 0 24 24">
                  <path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
    }

    // Socket.IO 연결
    function connectSocket() {
        if (typeof io === 'undefined') {
            console.error('Socket.IO 라이브러리를 찾을 수 없습니다.');
            return;
        }

        socket = io(CONFIG.serverUrl);

        socket.on('connect', function() {
            console.log('소켓 연결됨');
            isConnected = true;
            updateStatus('connected', '연결됨');

            // 채팅 시작
            socket.emit('user_join', {});
        });

        socket.on('disconnect', function() {
            console.log('소켓 연결 해제됨');
            isConnected = false;
            updateStatus('disconnected', '연결이 끊어졌습니다');
        });

        socket.on('user_join', function(data) {
            chatId = data.chatId;
            currentStatus = data.status;
            updateStatus(data.status, getStatusMessage(data.status));
            console.log('채팅 시작됨:', chatId);
        });

        socket.on('admin_message', function(data) {
            addMessage('admin', data.message.text);
            scrollToBottom();
        });

        socket.on('admin_joined', function(data) {
            currentStatus = 'active';
            updateStatus('active', '관리자가 연결되었습니다');
            if (data.message) {
                addMessage('system', data.message);
            }
        });

        socket.on('system_message', function(data) {
            if (data.message) {
                addMessage('system', data.message.text);
            }
        });

        socket.on('chat_end', function(data) {
            currentStatus = 'ended';
            updateStatus('ended', data.message || '채팅이 종료되었습니다');
            addMessage('system', data.message || '채팅이 종료되었습니다');
            disableInput();
        });

        socket.on('error', function(data) {
            console.error('소켓 에러:', data);
            addMessage('system', '오류가 발생했습니다: ' + data.message);
        });
    }

    // Socket.IO 라이브러리 로드
    function loadSocketIO() {
        return new Promise((resolve, reject) => {
            if (typeof io !== 'undefined') {
                resolve();
                return;
            }

            const script = document.createElement('script');
            script.src = CONFIG.serverUrl + '/socket.io/socket.io.js';
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    // 상태 업데이트
    function updateStatus(status, message) {
        const statusEl = document.getElementById('chat-widget-status');
        if (statusEl) {
            statusEl.textContent = message;
            statusEl.className = `chat-widget-status ${status}`;
        }

        const sendBtn = document.getElementById('chat-widget-send');
        const input = document.getElementById('chat-widget-input');

        if (status === 'connected' || status === 'waiting' || status === 'active') {
            if (sendBtn) sendBtn.disabled = false;
            if (input) input.disabled = false;
        } else {
            if (sendBtn) sendBtn.disabled = true;
            if (input) input.disabled = true;
        }
    }

    // 상태 메시지 가져오기
    function getStatusMessage(status) {
        switch (status) {
            case 'waiting': return '관리자 연결을 기다리는 중...';
            case 'active': return '관리자와 연결됨';
            case 'ended': return '채팅이 종료됨';
            default: return '연결 중...';
        }
    }

    // 메시지 추가
    function addMessage(type, text) {
        const messagesEl = document.getElementById('chat-widget-messages');
        if (!messagesEl) return;

        const messageEl = document.createElement('div');
        messageEl.className = `chat-message ${type}`;
        messageEl.textContent = text;

        messagesEl.appendChild(messageEl);
        scrollToBottom();
    }

    // 스크롤을 맨 아래로
    function scrollToBottom() {
        const messagesEl = document.getElementById('chat-widget-messages');
        if (messagesEl) {
            messagesEl.scrollTop = messagesEl.scrollHeight;
        }
    }

    // 메시지 전송
    function sendMessage() {
        const input = document.getElementById('chat-widget-input');
        const message = input.value.trim();

        if (!message || !isConnected || !chatId || currentStatus === 'ended') {
            return;
        }

        // 사용자 메시지 표시
        addMessage('user', message);

        // 서버로 전송
        socket.emit('user_message', {
            chatId: chatId,
            message: message
        });

        // 입력창 초기화
        input.value = '';
        input.style.height = 'auto';
    }

    // 입력 비활성화
    function disableInput() {
        const input = document.getElementById('chat-widget-input');
        const sendBtn = document.getElementById('chat-widget-send');

        if (input) {
            input.disabled = true;
            input.placeholder = '채팅이 종료되었습니다';
        }
        if (sendBtn) {
            sendBtn.disabled = true;
        }
    }

    // 텍스트 영역 자동 크기 조절
    function autoResizeTextarea(textarea) {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 80) + 'px';
    }

    // 이벤트 리스너 설정
    function setupEventListeners() {
        // 토글 버튼
        const toggleBtn = document.getElementById('chat-widget-toggle');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', function() {
                const window = document.getElementById('chat-widget-window');
                if (window.classList.contains('open')) {
                    window.classList.remove('open');
                } else {
                    window.classList.add('open');
                    // 처음 열 때 소켓 연결
                    if (!socket) {
                        loadSocketIO().then(() => {
                            connectSocket();
                        }).catch(() => {
                            updateStatus('error', '연결에 실패했습니다');
                        });
                    }
                }
            });
        }

        // 닫기 버튼
        const closeBtn = document.getElementById('chat-widget-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', function() {
                const window = document.getElementById('chat-widget-window');
                window.classList.remove('open');
            });
        }

        // 전송 버튼
        const sendBtn = document.getElementById('chat-widget-send');
        if (sendBtn) {
            sendBtn.addEventListener('click', sendMessage);
        }

        // 입력창
        const input = document.getElementById('chat-widget-input');
        if (input) {
            input.addEventListener('input', function() {
                autoResizeTextarea(this);
            });

            input.addEventListener('keydown', function(e) {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                }
            });
        }

        // ESC 키로 창 닫기
        document.addEventListener('keydown', function(e) {
            if (e.key === 'Escape') {
                const window = document.getElementById('chat-widget-window');
                if (window.classList.contains('open')) {
                    window.classList.remove('open');
                }
            }
        });
    }

    // 위젯 초기화
    function initWidget() {
        // CSS 로드
        loadCSS();

        // HTML 추가
        const widgetContainer = document.createElement('div');
        widgetContainer.innerHTML = createWidgetHTML();
        document.body.appendChild(widgetContainer.firstElementChild);

        // 이벤트 리스너 설정
        setupEventListeners();

        console.log('채팅 위젯이 초기화되었습니다.');
    }

    // DOM 로드 완료 후 초기화
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initWidget);
    } else {
        initWidget();
    }

    // 전역 객체로 노출 (디버깅용)
    window.ChatWidget = {
        socket: () => socket,
        chatId: () => chatId,
        status: () => currentStatus,
        config: CONFIG
    };

})();