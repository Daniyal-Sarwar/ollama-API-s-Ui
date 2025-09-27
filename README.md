# 🤖 Ollama Chatbot

A modern, web-based chatbot interface that connects to your local Ollama LLM server. Built with FastAPI and featuring real-time chat capabilities through WebSockets.

## ✨ Features

- **Real-time Chat**: WebSocket-based real-time communication
- **Multiple Models**: Support for all Ollama models with easy switching
- **Responsive UI**: Clean, modern interface that works on desktop and mobile
- **Customizable Settings**: Adjust temperature, system prompts, and more
- **Chat History**: Maintains conversation context within sessions
- **RESTful API**: Full API for integration with other applications
- **Health Monitoring**: Built-in health checks and connection monitoring
- **Easy Setup**: Simple installation and configuration

## 🚀 Quick Start

### Prerequisites

1. **Python 3.8+** installed on your system
2. **Ollama** installed and running
   ```bash
   # Install Ollama (if not already installed)
   # Visit: https://ollama.ai/download
   
   # Start Ollama server
   ollama serve
   
   # Pull a model (example)
   ollama pull llama3.2
   ```

### Installation

1. **Clone or download this project**
   ```bash
   cd pilot-project
   ```

2. **Run the startup script**
   
   **Windows:**
   ```bash
   start.bat
   ```
   
   **Linux/Mac:**
   ```bash
   chmod +x start.sh
   ./start.sh
   ```

3. **Open your browser**
   - Navigate to: `http://localhost:8000`
   - API documentation: `http://localhost:8000/docs`

### Manual Installation

If you prefer manual setup:

```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# Linux/Mac:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the application
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## 🎛️ Configuration

The application can be configured through environment variables or by editing `config.py`:

### Environment Variables

```bash
# Ollama server settings
OLLAMA_BASE_URL=http://localhost:11434
DEFAULT_MODEL=llama3.2

# Application settings
APP_HOST=0.0.0.0
APP_PORT=8000
APP_RELOAD=true

# Chat settings
MAX_CHAT_HISTORY=20
DEFAULT_TEMPERATURE=0.7
DEFAULT_MAX_TOKENS=2048
REQUEST_TIMEOUT=120

# Logging
LOG_LEVEL=INFO
```

### Custom System Prompts

Edit `config.py` to add custom system prompts:

```python
DEFAULT_SYSTEM_PROMPTS = {
    "assistant": "You are a helpful AI assistant...",
    "coding": "You are a coding assistant...",
    "creative": "You are a creative writing assistant...",
    # Add your own prompts here
}
```

## 📡 API Endpoints

### Chat Endpoints

- `POST /api/chat` - Send a chat message
- `WS /ws` - WebSocket for real-time chat

### Model Management

- `GET /api/models` - List available models
- `GET /api/health` - Health check

### Example API Usage

```python
import requests

# Send a chat message
response = requests.post("http://localhost:8000/api/chat", json={
    "message": "Hello, how are you?",
    "model": "llama3.2",
    "temperature": 0.7
})

print(response.json())
```

```javascript
// WebSocket connection
const ws = new WebSocket('ws://localhost:8000/ws');

ws.onopen = function() {
    // Send message
    ws.send(JSON.stringify({
        message: "Hello!",
        model: "llama3.2",
        temperature: 0.7
    }));
};

ws.onmessage = function(event) {
    const data = JSON.parse(event.data);
    console.log('Response:', data.content);
};
```

## 🎨 Interface Features

### Web UI

- **Model Selection**: Choose from available Ollama models
- **Temperature Control**: Adjust response creativity (0.0 - 2.0)
- **Real-time Typing**: See when the assistant is generating responses
- **Message History**: Scroll through your conversation
- **Clear Chat**: Start fresh conversations
- **Responsive Design**: Works on desktop, tablet, and mobile

### Keyboard Shortcuts

- `Enter` - Send message
- `Ctrl+L` - Clear chat (focus on input field)

## 🔧 Advanced Usage

### Custom Model Options

You can customize model behavior by modifying the options in `config.py`:

```python
@classmethod
def get_model_options(cls) -> Dict[str, Any]:
    return {
        "temperature": 0.7,      # Creativity (0.0-2.0)
        "num_predict": 2048,     # Max tokens to generate
        "top_k": 40,             # Top-k sampling
        "top_p": 0.9,            # Nucleus sampling
        "repeat_penalty": 1.1,   # Repetition penalty
        "num_ctx": 4096,         # Context window size
    }
```

### Adding New Features

The application is designed to be easily extensible:

1. **New endpoints**: Add to `main.py`
2. **UI modifications**: Edit the HTML template in `main.py`
3. **Client features**: Extend `ollama_client.py`
4. **Configuration**: Add to `config.py`

## 🐛 Troubleshooting

### Common Issues

1. **Ollama not running**
   ```
   Error: Failed to connect to Ollama server
   ```
   **Solution**: Start Ollama with `ollama serve`

2. **Model not found**
   ```
   Error: model 'llama3.2' not found
   ```
   **Solution**: Pull the model with `ollama pull llama3.2`

3. **Port already in use**
   ```
   Error: [Errno 98] Address already in use
   ```
   **Solution**: Change the port in `config.py` or stop other services

4. **WebSocket connection fails**
   - Check firewall settings
   - Ensure the application is running
   - Try refreshing the browser

### Debug Mode

Enable detailed logging by setting:

```bash
export LOG_LEVEL=DEBUG
```

### Health Check

Check if everything is working:

```bash
curl http://localhost:8000/api/health
```

## 🤝 Contributing

Feel free to contribute to this project:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📝 License

This project is open source and available under the MIT License.

## 🙏 Acknowledgments

- **Ollama** for providing the excellent local LLM server
- **FastAPI** for the amazing web framework
- **Uvicorn** for the ASGI server

## 🔗 Links

- [Ollama Documentation](https://github.com/ollama/ollama)
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Available Models](https://ollama.ai/library)

---

**Happy Chatting! 🎉**
