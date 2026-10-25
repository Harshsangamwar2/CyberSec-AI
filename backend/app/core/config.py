from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
from typing import Optional

class Settings(BaseSettings):
    # Core settings
    PROJECT_NAME: str = "CyberSageAi"
    API_PREFIX: str = "/api"
    VERSION: str = "0.1.0"

    # Database
    DATABASE_URL: str = Field(..., env="DATABASE_URL")

    # Supabase JWT verification
    SUPABASE_JWT_SECRET: str = Field(..., env="SUPABASE_JWT_SECRET")

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

settings = Settings()
