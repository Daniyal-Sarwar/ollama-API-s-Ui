"""
Ollama client utilities for interacting with the Ollama API
"""

import httpx
import json
import logging
from typing import List, Dict, Any, AsyncGenerator, Optional
from pydantic import BaseModel
from config import Config

logger = logging.getLogger(__name__)

class ModelInfo(BaseModel):
    name: str
    size: Optional[int] = None
    digest: Optional[str] = None
    modified_at: Optional[str] = None
    details: Optional[Dict[str, Any]] = None

class GenerationStats(BaseModel):
    total_duration: Optional[int] = None
    load_duration: Optional[int] = None
    prompt_eval_count: Optional[int] = None
    prompt_eval_duration: Optional[int] = None
    eval_count: Optional[int] = None
    eval_duration: Optional[int] = None
    
    @property
    def tokens_per_second(self) -> Optional[float]:
        """Calculate tokens per second"""
        if self.eval_count and self.eval_duration:
            return (self.eval_count / self.eval_duration) * 1_000_000_000
        return None

class OllamaResponse(BaseModel):
    model: str
    content: str
    done: bool
    stats: Optional[GenerationStats] = None

class OllamaClient:
    """Enhanced Ollama client with error handling and connection management"""
    
    def __init__(self, base_url: str = Config.OLLAMA_BASE_URL):
        self.base_url = base_url.rstrip('/')
        self.client = httpx.AsyncClient(
            timeout=httpx.Timeout(Config.REQUEST_TIMEOUT),
            limits=httpx.Limits(max_keepalive_connections=5, max_connections=10)
        )
        
    async def __aenter__(self):
        return self
        
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.close()
        
    async def close(self):
        """Close the HTTP client"""
        await self.client.aclose()
    
    async def health_check(self) -> bool:
        """Check if Ollama server is running"""
        try:
            response = await self.client.get(f"{self.base_url}/api/tags", timeout=5.0)
            return response.status_code == 200
        except Exception as e:
            logger.error(f"Health check failed: {e}")
            return False
    
    async def list_models(self) -> List[ModelInfo]:
        """Get list of available models"""
        try:
            response = await self.client.get(f"{self.base_url}/api/tags")
            response.raise_for_status()
            data = response.json()
            
            models = []
            for model_data in data.get("models", []):
                models.append(ModelInfo(
                    name=model_data["name"],
                    size=model_data.get("size"),
                    digest=model_data.get("digest"),
                    modified_at=model_data.get("modified_at"),
                    details=model_data.get("details", {})
                ))
            
            logger.info(f"Found {len(models)} available models")
            return models
            
        except httpx.HTTPStatusError as e:
            logger.error(f"HTTP error while fetching models: {e.response.status_code}")
            raise Exception(f"Failed to fetch models: HTTP {e.response.status_code}")
        except Exception as e:
            logger.error(f"Error fetching models: {e}")
            raise Exception(f"Failed to connect to Ollama server: {str(e)}")
    
    async def show_model_info(self, model_name: str) -> Dict[str, Any]:
        """Get detailed information about a specific model"""
        try:
            response = await self.client.post(
                f"{self.base_url}/api/show",
                json={"name": model_name}
            )
            response.raise_for_status()
            return response.json()
        except Exception as e:
            logger.error(f"Error getting model info for {model_name}: {e}")
            raise Exception(f"Failed to get model info: {str(e)}")
    
    async def generate_chat_response(
        self, 
        messages: List[Dict[str, str]], 
        model: str = Config.DEFAULT_MODEL,
        stream: bool = False,
        **options
    ) -> OllamaResponse:
        """Generate a chat response"""
        try:
            # Merge with default options
            merged_options = Config.get_model_options()
            merged_options.update(options)
            
            payload = {
                "model": model,
                "messages": messages,
                "stream": stream,
                "options": merged_options
            }
            
            logger.info(f"Generating response with model: {model}")
            logger.debug(f"Request payload: {payload}")
            
            response = await self.client.post(
                f"{self.base_url}/api/chat",
                json=payload
            )
            logger.debug(f"Response status: {response.status_code}")
            response.raise_for_status()
            data = response.json()
            logger.debug(f"Response data: {data}")
            
            # Parse response
            stats = None
            if not stream and data.get("done"):
                stats = GenerationStats(
                    total_duration=data.get("total_duration"),
                    load_duration=data.get("load_duration"),
                    prompt_eval_count=data.get("prompt_eval_count"),
                    prompt_eval_duration=data.get("prompt_eval_duration"),
                    eval_count=data.get("eval_count"),
                    eval_duration=data.get("eval_duration")
                )
            
            return OllamaResponse(
                model=data["model"],
                content=data["message"]["content"],
                done=data.get("done", True),
                stats=stats
            )
            
        except httpx.HTTPStatusError as e:
            logger.error(f"HTTP error during chat: {e.response.status_code}")
            error_detail = "Unknown error"
            try:
                error_data = e.response.json()
                error_detail = error_data.get("error", str(e))
            except:
                error_detail = str(e)
            raise Exception(f"Chat request failed: {error_detail}")
        except Exception as e:
            logger.error(f"Error during chat generation: {e}")
            raise Exception(f"Failed to generate response: {str(e)}")
    
    async def generate_streaming_response(
        self, 
        messages: List[Dict[str, str]], 
        model: str = Config.DEFAULT_MODEL,
        **options
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """Generate streaming chat response"""
        try:
            merged_options = Config.get_model_options()
            merged_options.update(options)
            
            payload = {
                "model": model,
                "messages": messages,
                "stream": True,
                "options": merged_options
            }
            
            logger.info(f"Starting streaming response with model: {model}")
            
            async with self.client.stream(
                "POST",
                f"{self.base_url}/api/chat",
                json=payload
            ) as response:
                response.raise_for_status()
                
                async for line in response.aiter_lines():
                    if line:
                        try:
                            data = json.loads(line)
                            yield data
                        except json.JSONDecodeError as e:
                            logger.warning(f"Failed to parse JSON line: {line}")
                            continue
                            
        except httpx.HTTPStatusError as e:
            logger.error(f"HTTP error during streaming: {e.response.status_code}")
            raise Exception(f"Streaming request failed: HTTP {e.response.status_code}")
        except Exception as e:
            logger.error(f"Error during streaming generation: {e}")
            raise Exception(f"Failed to generate streaming response: {str(e)}")
    
    async def pull_model(self, model_name: str) -> AsyncGenerator[Dict[str, Any], None]:
        """Pull a model from the Ollama library"""
        try:
            payload = {"name": model_name}
            
            async with self.client.stream(
                "POST",
                f"{self.base_url}/api/pull",
                json=payload
            ) as response:
                response.raise_for_status()
                
                async for line in response.aiter_lines():
                    if line:
                        try:
                            data = json.loads(line)
                            yield data
                        except json.JSONDecodeError:
                            continue
                            
        except Exception as e:
            logger.error(f"Error pulling model {model_name}: {e}")
            raise Exception(f"Failed to pull model: {str(e)}")
    
    async def delete_model(self, model_name: str) -> bool:
        """Delete a model"""
        try:
            response = await self.client.request(
                "DELETE",
                f"{self.base_url}/api/delete",
                json={"name": model_name}
            )
            response.raise_for_status()
            return True
        except Exception as e:
            logger.error(f"Error deleting model {model_name}: {e}")
            return False
