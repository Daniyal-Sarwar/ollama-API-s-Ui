"""
FastAPI Chatbot Application
A web-based chatbot interface that connects to Ollama LLM server
"""

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import HTMLResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import json
import uvicorn
from datetime import datetime
import logging
import os

from config import Config
from ollama_client import OllamaClient, ModelInfo, OllamaResponse

# Configure logging
logging.basicConfig(
    level=getattr(logging, Config.LOG_LEVEL.upper()),
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Ollama Chatbot",
    description="A web-based chatbot interface for Ollama LLM",
    version="1.0.0"
)

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Data Models
class ChatMessage(BaseModel):
    role: str  # "user", "assistant", "system"
    content: str
    timestamp: Optional[datetime] = None

class ChatRequest(BaseModel):
    message: str
    model: Optional[str] = Config.DEFAULT_MODEL
    system_prompt: Optional[str] = None
    temperature: Optional[float] = Config.DEFAULT_TEMPERATURE
    max_tokens: Optional[int] = Config.DEFAULT_MAX_TOKENS

class ChatResponse(BaseModel):
    response: str
    model: str
    total_duration: Optional[int] = None
    eval_count: Optional[int] = None
    eval_duration: Optional[int] = None
    tokens_per_second: Optional[float] = None

# In-memory storage for chat sessions (in production, use a database)
chat_sessions: Dict[str, List[ChatMessage]] = {}

# Initialize Ollama client
ollama_client = OllamaClient()

# Mount static files
frontend_path = os.path.join(os.path.dirname(__file__), "frontend-vanilla")
if os.path.exists(frontend_path):
    app.mount("/static", StaticFiles(directory=frontend_path), name="static")

# API Routes
@app.get("/", response_class=HTMLResponse)
async def read_root():
    """Serve the modern frontend"""
    frontend_file = os.path.join(os.path.dirname(__file__), "frontend-vanilla", "index.html")
    if os.path.exists(frontend_file):
        return FileResponse(frontend_file)
    else:
        # Fallback message
        return HTMLResponse("""
        <html>
            <head><title>Ollama Chatbot</title></head>
            <body>
                <h1>Ollama Chatbot</h1>
                <p>Frontend not found. Please check the frontend-vanilla directory.</p>
                <p>API documentation is available at <a href="/docs">/docs</a></p>
            </body>
        </html>
        """)

@app.get("/api/models")
async def get_models():
    """Get list of available models"""
    try:
        return await ollama_client.list_models()
    except Exception as e:
        logger.error(f"Failed to get models: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/chat")
async def chat(request: ChatRequest):
    """Send a chat message and get response"""
    try:
        # Prepare messages for Ollama
        messages = []
        
        # Add system prompt if provided
        if request.system_prompt:
            messages.append({"role": "system", "content": request.system_prompt})
        
        # Add user message
        messages.append({"role": "user", "content": request.message})
        
        # Prepare options
        options = {}
        if request.temperature is not None:
            options["temperature"] = request.temperature
        if request.max_tokens is not None:
            options["num_predict"] = request.max_tokens
        
        # Get response from Ollama
        result = await ollama_client.generate_chat_response(
            messages=messages,
            model=request.model or Config.DEFAULT_MODEL,
            **options
        )
        
        return ChatResponse(
            response=result.content,
            model=result.model,
            total_duration=result.stats.total_duration if result.stats else None,
            eval_count=result.stats.eval_count if result.stats else None,
            eval_duration=result.stats.eval_duration if result.stats else None,
            tokens_per_second=result.stats.tokens_per_second if result.stats else None
        )
        
    except Exception as e:
        logger.error(f"Chat error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# WebSocket endpoint for real-time chat
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    session_id = f"session_{datetime.now().timestamp()}"
    chat_sessions[session_id] = []
    
    try:
        while True:
            # Receive message from client
            data = await websocket.receive_text()
            message_data = json.loads(data)
            
            user_message = message_data.get("message", "")
            model = message_data.get("model", Config.DEFAULT_MODEL)
            temperature = message_data.get("temperature", Config.DEFAULT_TEMPERATURE)
            
            # Add user message to session
            chat_sessions[session_id].append(
                ChatMessage(role="user", content=user_message, timestamp=datetime.now())
            )
            
            # Prepare messages for Ollama (last 10 messages for context)
            messages = []
            for msg in chat_sessions[session_id][-10:]:
                messages.append({"role": msg.role, "content": msg.content})
            
            try:
                # Send thinking indicator
                await websocket.send_text(json.dumps({
                    "type": "thinking"
                }))
                
                # Get streaming response from Ollama
                full_response = ""
                stats = None
                
                # Send stream start signal
                await websocket.send_text(json.dumps({
                    "type": "stream_start",
                    "model": model
                }))
                
                async for chunk_data in ollama_client.generate_streaming_response(
                    messages=messages,
                    model=model,
                    temperature=temperature
                ):
                    if chunk_data.get("done", False):
                        # Final chunk with stats
                        stats = chunk_data
                        break
                    else:
                        # Content chunk
                        chunk_content = chunk_data.get("message", {}).get("content", "")
                        if chunk_content:
                            full_response += chunk_content
                            
                            # Send chunk to client
                            await websocket.send_text(json.dumps({
                                "type": "stream_chunk",
                                "content": chunk_content
                            }))
                
                # Add assistant response to session
                chat_sessions[session_id].append(
                    ChatMessage(role="assistant", content=full_response, timestamp=datetime.now())
                )
                
                # Send stream end signal
                await websocket.send_text(json.dumps({
                    "type": "stream_end",
                    "stats": {
                        "total_duration": stats.get("total_duration"),
                        "eval_count": stats.get("eval_count"),
                        "eval_duration": stats.get("eval_duration"),
                        "tokens_per_second": (stats.get("eval_count", 0) / stats.get("eval_duration", 1)) * 1_000_000_000 if stats.get("eval_duration") else None
                    } if stats else None
                }))
                
            except Exception as e:
                logger.error(f"Error generating response: {e}")
                await websocket.send_text(json.dumps({
                    "type": "error",
                    "content": f"Failed to generate response: {str(e)}"
                }))
                
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected for session {session_id}")
        if session_id in chat_sessions:
            del chat_sessions[session_id]

@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    try:
        # Test connection to Ollama
        models = await ollama_client.list_models()
        return {
            "status": "healthy",
            "ollama_connected": True,
            "available_models": len(models)
        }
    except Exception as e:
        return {
            "status": "unhealthy",
            "ollama_connected": False,
            "error": str(e)
        }

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )
