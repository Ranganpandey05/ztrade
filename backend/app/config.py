from secrets import token_urlsafe

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", validate_default=True)
    PROJECT_NAME: str = "ZTradeNeo"
    DATABASE_URL: str = "sqlite+aiosqlite:///./ztradeneo.db"
    DEFAULT_USER_FUNDS: float = 100000.0
    ENABLE_EXTERNAL_DATA: bool = False
    GEMINI_API_KEY: str = ""
    JWT_SECRET: str = ""

    @field_validator("JWT_SECRET")
    @classmethod
    def signing_key(cls, value: str) -> str:
        # For local demos, sessions expire when the process restarts.
        if not value.strip():
            return token_urlsafe(48)
        if len(value.strip()) < 32:
            raise ValueError("Use a random JWT secret with at least 32 characters.")
        return value


settings = Settings()
