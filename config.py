"""
Configuration settings for the Ollama Chatbot
"""

import os
from typing import Dict, Any

class Config:
    # Ollama server settings
    OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
    DEFAULT_MODEL: str = os.getenv("DEFAULT_MODEL", "llama3.2")
    
    # FastAPI settings
    APP_HOST: str = os.getenv("APP_HOST", "0.0.0.0")
    APP_PORT: int = int(os.getenv("APP_PORT", "8000"))
    APP_RELOAD: bool = os.getenv("APP_RELOAD", "true").lower() == "true"
    
    # Chat settings
    MAX_CHAT_HISTORY: int = int(os.getenv("MAX_CHAT_HISTORY", "20"))
    DEFAULT_TEMPERATURE: float = float(os.getenv("DEFAULT_TEMPERATURE", "0.7"))
    DEFAULT_MAX_TOKENS: int = int(os.getenv("DEFAULT_MAX_TOKENS", "2048"))
    REQUEST_TIMEOUT: int = int(os.getenv("REQUEST_TIMEOUT", "120"))
    
    # WebSocket settings
    WS_HEARTBEAT_INTERVAL: int = int(os.getenv("WS_HEARTBEAT_INTERVAL", "30"))
    
    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    
    # System prompts
    DEFAULT_SYSTEM_PROMPTS: Dict[str, str] = {
        "assistant": "You are a helpful AI assistant. Be concise and accurate in your responses.",
        "coding": "You are a coding assistant. Help with programming questions and provide clean, well-commented code.",
        "creative": "You are a creative writing assistant. Help with storytelling, poetry, and creative content.",
        "academic": "You are an academic assistant. Provide detailed, well-researched responses with proper explanations."
    }
    
    @classmethod
    def get_model_options(cls) -> Dict[str, Any]:
        """Get default model options"""
        return {
            "temperature": cls.DEFAULT_TEMPERATURE,
            "num_predict": cls.DEFAULT_MAX_TOKENS,
            "top_k": 40,
            "top_p": 0.9,
            "repeat_penalty": 1.1
        }
