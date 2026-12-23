from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field


class Settings(BaseSettings):
    # Core settings
    PROJECT_NAME: str = "CyberSec-RAG"
    API_PREFIX: str = "/api"
    VERSION: str = "0.2.0"

    # Database (PostgreSQL / Supabase with pgvector)
    DATABASE_URL: str = Field(
        default="postgresql+asyncpg://postgres:postgres@localhost:5432/cybersageai",
        env="DATABASE_URL",
    )

    # Supabase JWT verification (optional when running in local mode)
    SUPABASE_JWT_SECRET: str = Field(default="", env="SUPABASE_JWT_SECRET")

    # CORS — comma-separated list of allowed frontend origins
    ALLOWED_ORIGINS: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173",
        env="ALLOWED_ORIGINS",
    )

    # Ollama LLM settings
    OLLAMA_BASE_URL: str = Field(default="http://localhost:11434", env="OLLAMA_BASE_URL")
    OLLAMA_MODEL: str = Field(default="", env="OLLAMA_MODEL")

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]


settings = Settings()
