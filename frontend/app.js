// Ollama Chatbot Frontend Application
class OllamaChatbot {
    constructor() {
        this.apiBase = 'http://localhost:8000/api';
        this.ws = null;
        this.models = [];
        this.currentModel = '';
        this.messageCount = 0;
        this.tokenCount = 0;
        this.responseTimes = [];
        this.isConnected = false;
        
        this.systemPrompts = {
            'assistant': 'You are a helpful AI assistant. Be concise and accurate in your responses.',
            'coding': 'You are a coding assistant. Help with programming questions and provide clean, well-commented code.',
            'creative': 'You are a creative writing assistant. Help with storytelling, poetry, and creative content.',
            'academic': 'You are an academic assistant. Provide detailed, well-researched responses with proper explanations.'
        };
        
        this.init();
    }
    
    async init() {
        this.setupEventListeners();
        this.setupWebSocket();
        await this.loadModels();
        this.updateConnectionStatus();
        this.focusInput();
    }
    
    setupEventListeners() {
        // Send button
        document.getElementById('sendButton').addEventListener('click', () => this.sendMessage());
        
        // Message input
        const messageInput = document.getElementById('messageInput');
        messageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });
        messageInput.addEventListener('input', () => this.adjustTextareaHeight());
        
        // Temperature slider
        const temperatureSlider = document.getElementById('temperatureSlider');
        temperatureSlider.addEventListener('input', (e) => {
            document.getElementById('temperatureValue').textContent = e.target.value;
        });
        
        // Clear chat button
        document.getElementById('clearChatBtn').addEventListener('click', () => this.clearChat());
        
        // Export chat button
        document.getElementById('exportChatBtn').addEventListener('click', () => this.exportChat());
        
        // Model selection
        document.getElementById('modelSelect').addEventListener('change', (e) => {
            this.currentModel = e.target.value;
        });
    }
    
    setupWebSocket() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//localhost:8000/ws`;
        
        this.ws = new WebSocket(wsUrl);
        
        this.ws.onopen = () => {
            console.log('WebSocket connected');
            this.isConnected = true;
            this.updateConnectionStatus();
        };
        
        this.ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.handleWebSocketMessage(data);
        };
        
        this.ws.onclose = () => {
            console.log('WebSocket disconnected');
            this.isConnected = false;
            this.updateConnectionStatus();
            // Attempt to reconnect after 3 seconds
            setTimeout(() => this.setupWebSocket(), 3000);
        };
        
        this.ws.onerror = (error) => {
            console.error('WebSocket error:', error);
            this.isConnected = false;
            this.updateConnectionStatus();
        };
    }
    
    handleWebSocketMessage(data) {
        if (data.type === 'thinking') {
            this.showThinkingIndicator();
        } else if (data.type === 'stream_start') {
            this.hideThinkingIndicator();
            this.startStreamingResponse(data.model);
        } else if (data.type === 'stream_chunk') {
            this.appendToStreamingResponse(data.content);
        } else if (data.type === 'stream_end') {
            this.endStreamingResponse(data.stats);
            this.enableInput();
            
            // Update stats
            this.messageCount++;
            this.updateStats();
        } else if (data.type === 'response') {
            this.hideTypingIndicator();
            this.addMessage(data.content, 'assistant', data.model);
            this.enableInput();
            
            // Update stats
            this.messageCount++;
            this.updateStats();
        } else if (data.type === 'error') {
            this.hideThinkingIndicator();
            this.hideTypingIndicator();
            this.addMessage(`Error: ${data.content}`, 'assistant', '', true);
            this.enableInput();
        }
    }
    
    async loadModels() {
        try {
            const response = await fetch(`${this.apiBase}/models`);
            if (!response.ok) throw new Error('Failed to fetch models');
            
            this.models = await response.json();
            this.populateModelSelect();
            
            // Set default model
            if (this.models.length > 0) {
                this.currentModel = this.models[0].name;
                document.getElementById('modelSelect').value = this.currentModel;
            }
        } catch (error) {
            console.error('Failed to load models:', error);
            this.showError('Failed to load models. Please check if the API server is running.');
        }
    }
    
    populateModelSelect() {
        const select = document.getElementById('modelSelect');
        select.innerHTML = '';
        
        if (this.models.length === 0) {
            select.innerHTML = '<option value="">No models available</option>';
            return;
        }
        
        this.models.forEach(model => {
            const option = document.createElement('option');
            option.value = model.name;
            option.textContent = `${model.name} (${this.formatFileSize(model.size)})`;
            select.appendChild(option);
        });
    }
    
    formatFileSize(bytes) {
        if (!bytes) return 'Unknown';
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(1024));
        return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
    }
    
    sendMessage() {
        const messageInput = document.getElementById('messageInput');
        const message = messageInput.value.trim();
        
        if (!message || !this.isConnected) return;
        
        // Add user message to chat
        this.addMessage(message, 'user');
        
        // Clear input and disable
        messageInput.value = '';
        this.adjustTextareaHeight();
        this.disableInput();
        this.showTypingIndicator();
        
        // Prepare message data
        const messageData = {
            message: message,
            model: this.currentModel || this.models[0]?.name,
            temperature: parseFloat(document.getElementById('temperatureSlider').value),
            max_tokens: parseInt(document.getElementById('maxTokensInput').value),
            system_prompt: this.getSystemPrompt()
        };
        
        // Send via WebSocket
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(messageData));
        } else {
            this.hideTypingIndicator();
            this.addMessage('Connection lost. Please wait for reconnection...', 'assistant', '', true);
            this.enableInput();
        }
    }
    
    getSystemPrompt() {
        const selected = document.getElementById('systemPromptSelect').value;
        return selected ? this.systemPrompts[selected] : '';
    }
    
    addMessage(content, role, model = '', isError = false) {
        const messagesContainer = document.getElementById('chatMessages');
        const messageElement = document.createElement('div');
        messageElement.className = `message ${role}-message fade-in`;
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = role === 'user' ? '👤' : '🤖';
        
        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        
        const messageText = document.createElement('div');
        messageText.className = 'message-text';
        
        if (isError) {
            messageText.style.background = 'var(--error-color)';
            messageText.style.color = 'white';
        }
        
        // Process content (markdown support)
        if (role === 'assistant' && !isError) {
            messageText.innerHTML = this.processMarkdown(content);
        } else {
            messageText.textContent = content;
        }
        
        const messageMeta = document.createElement('div');
        messageMeta.className = 'message-meta';
        
        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = new Date().toLocaleTimeString();
        messageMeta.appendChild(timeSpan);
        
        if (model) {
            const modelSpan = document.createElement('span');
            modelSpan.textContent = ` • ${model}`;
            modelSpan.style.color = 'var(--text-muted)';
            messageMeta.appendChild(modelSpan);
        }
        
        messageContent.appendChild(messageText);
        messageContent.appendChild(messageMeta);
        messageElement.appendChild(avatar);
        messageElement.appendChild(messageContent);
        
        messagesContainer.appendChild(messageElement);
        this.scrollToBottom();
        
        // Highlight code blocks
        this.highlightCodeBlocks(messageElement);
    }
    
    processMarkdown(text) {
        // Simple markdown processing
        text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
        text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
        
        // Code blocks
        text = text.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
            return `<pre><code class="language-${lang || 'text'}">${this.escapeHtml(code.trim())}</code></pre>`;
        });
        
        // Line breaks
        text = text.replace(/\n/g, '<br>');
        
        return text;
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    highlightCodeBlocks(element) {
        const codeBlocks = element.querySelectorAll('pre code');
        codeBlocks.forEach(block => {
            if (typeof hljs !== 'undefined') {
                hljs.highlightElement(block);
            }
        });
    }
    
    showTypingIndicator() {
        document.getElementById('typingIndicator').style.display = 'block';
        this.scrollToBottom();
    }
    
    hideTypingIndicator() {
        document.getElementById('typingIndicator').style.display = 'none';
    }
    
    showThinkingIndicator() {
        this.hideTypingIndicator();
        const indicator = document.getElementById('thinkingIndicator');
        if (!indicator) {
            // Create thinking indicator if it doesn't exist
            const messagesContainer = document.getElementById('chatMessages');
            const thinkingElement = document.createElement('div');
            thinkingElement.id = 'thinkingIndicator';
            thinkingElement.className = 'message assistant-message fade-in';
            thinkingElement.innerHTML = `
                <div class="message-avatar">🤖</div>
                <div class="message-content">
                    <div class="message-text thinking-animation">
                        <span class="thinking-dot"></span>
                        <span class="thinking-dot"></span>
                        <span class="thinking-dot"></span>
                        <span class="thinking-text">Thinking...</span>
                    </div>
                </div>
            `;
            messagesContainer.appendChild(thinkingElement);
        } else {
            indicator.style.display = 'block';
        }
        this.scrollToBottom();
    }
    
    hideThinkingIndicator() {
        const indicator = document.getElementById('thinkingIndicator');
        if (indicator) {
            indicator.remove();
        }
    }
    
    startStreamingResponse(model) {
        this.hideThinkingIndicator();
        
        const messagesContainer = document.getElementById('chatMessages');
        const streamingElement = document.createElement('div');
        streamingElement.id = 'streamingResponse';
        streamingElement.className = 'message assistant-message fade-in';
        
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = '🤖';
        
        const messageContent = document.createElement('div');
        messageContent.className = 'message-content';
        
        const messageText = document.createElement('div');
        messageText.className = 'message-text';
        messageText.id = 'streamingText';
        
        const messageMeta = document.createElement('div');
        messageMeta.className = 'message-meta';
        
        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = new Date().toLocaleTimeString();
        messageMeta.appendChild(timeSpan);
        
        if (model) {
            const modelSpan = document.createElement('span');
            modelSpan.textContent = ` • ${model}`;
            modelSpan.style.color = 'var(--text-muted)';
            messageMeta.appendChild(modelSpan);
        }
        
        // Add streaming cursor
        const cursor = document.createElement('span');
        cursor.className = 'streaming-cursor';
        cursor.textContent = '▊';
        messageText.appendChild(cursor);
        
        messageContent.appendChild(messageText);
        messageContent.appendChild(messageMeta);
        streamingElement.appendChild(avatar);
        streamingElement.appendChild(messageContent);
        
        messagesContainer.appendChild(streamingElement);
        this.scrollToBottom();
        
        this.streamingContent = '';
    }
    
    appendToStreamingResponse(content) {
        const streamingText = document.getElementById('streamingText');
        if (streamingText) {
            this.streamingContent += content;
            
            // Remove cursor temporarily
            const cursor = streamingText.querySelector('.streaming-cursor');
            if (cursor) cursor.remove();
            
            // Update content with markdown processing
            streamingText.innerHTML = this.processMarkdown(this.streamingContent);
            
            // Re-add cursor
            const newCursor = document.createElement('span');
            newCursor.className = 'streaming-cursor';
            newCursor.textContent = '▊';
            streamingText.appendChild(newCursor);
            
            this.scrollToBottom();
            
            // Highlight any new code blocks
            this.highlightCodeBlocks(streamingText);
        }
    }
    
    endStreamingResponse(stats) {
        const streamingElement = document.getElementById('streamingResponse');
        const streamingText = document.getElementById('streamingText');
        
        if (streamingElement && streamingText) {
            // Remove cursor
            const cursor = streamingText.querySelector('.streaming-cursor');
            if (cursor) cursor.remove();
            
            // Final content update
            streamingText.innerHTML = this.processMarkdown(this.streamingContent);
            
            // Remove IDs to prevent conflicts
            streamingElement.removeAttribute('id');
            streamingText.removeAttribute('id');
            
            // Add completion animation
            streamingElement.classList.add('stream-complete');
            
            // Highlight final code blocks
            this.highlightCodeBlocks(streamingElement);
            
            // Update token count if stats available
            if (stats && stats.eval_count) {
                this.tokenCount += stats.eval_count;
                this.updateStats();
            }
        }
        
        this.streamingContent = '';
    }
    
    disableInput() {
        document.getElementById('messageInput').disabled = true;
        document.getElementById('sendButton').disabled = true;
    }
    
    enableInput() {
        document.getElementById('messageInput').disabled = false;
        document.getElementById('sendButton').disabled = false;
        this.focusInput();
    }
    
    focusInput() {
        setTimeout(() => {
            document.getElementById('messageInput').focus();
        }, 100);
    }
    
    adjustTextareaHeight() {
        const textarea = document.getElementById('messageInput');
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
        
        // Enable/disable send button based on content
        const hasContent = textarea.value.trim().length > 0;
        document.getElementById('sendButton').disabled = !hasContent || !this.isConnected;
    }
    
    scrollToBottom() {
        const messagesContainer = document.getElementById('chatMessages');
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
    
    clearChat() {
        const messagesContainer = document.getElementById('chatMessages');
        messagesContainer.innerHTML = `
            <div class="message assistant-message fade-in">
                <div class="message-avatar">🤖</div>
                <div class="message-content">
                    <div class="message-text">
                        Hello! I'm your Ollama chatbot. How can I help you today?
                    </div>
                    <div class="message-meta">
                        <span class="message-time">${new Date().toLocaleTimeString()}</span>
                    </div>
                </div>
            </div>
        `;
        
        // Reset stats
        this.messageCount = 0;
        this.tokenCount = 0;
        this.responseTimes = [];
        this.updateStats();
    }
    
    exportChat() {
        const messages = document.querySelectorAll('.message');
        let chatText = 'Ollama Chatbot Conversation\\n';
        chatText += `Exported: ${new Date().toLocaleString()}\\n`;
        chatText += '=' .repeat(50) + '\\n\\n';
        
        messages.forEach(message => {
            const role = message.classList.contains('user-message') ? 'User' : 'Assistant';
            const content = message.querySelector('.message-text').textContent;
            const time = message.querySelector('.message-time').textContent;
            
            chatText += `[${time}] ${role}: ${content}\\n\\n`;
        });
        
        // Download as text file
        const blob = new Blob([chatText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ollama-chat-${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
    
    updateConnectionStatus() {
        const statusIndicator = document.getElementById('connectionStatus');
        const statusDot = statusIndicator.querySelector('.status-dot');
        
        if (this.isConnected) {
            statusDot.className = 'status-dot online';
            statusIndicator.innerHTML = '<span class="status-dot online"></span>Connected';
        } else {
            statusDot.className = 'status-dot offline';
            statusIndicator.innerHTML = '<span class="status-dot offline"></span>Disconnected';
        }
    }
    
    updateStats() {
        document.getElementById('messageCount').textContent = this.messageCount;
        document.getElementById('tokenCount').textContent = this.tokenCount;
        
        if (this.responseTimes.length > 0) {
            const avgTime = this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length;
            document.getElementById('avgResponseTime').textContent = `${Math.round(avgTime)}ms`;
        }
    }
    
    showError(message) {
        this.addMessage(message, 'assistant', '', true);
    }
}

// Initialize the chatbot when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.chatbot = new OllamaChatbot();
});

// Auto-adjust textarea height on input
document.addEventListener('input', (e) => {
    if (e.target.id === 'messageInput') {
        window.chatbot?.adjustTextareaHeight();
    }
});
