import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    PROJECT_NAME: str = "ZTradeNeo"
    DATABASE_URL: str = "sqlite+aiosqlite:///./ztradeneo.db"
    DEFAULT_USER_FUNDS: float = 100000.0
    
    # Optional API keys
    FYERS_APP_ID: str = ""
    FYERS_APP_SECRET: str = ""
    FYERS_REDIRECT_URI: str = "https://trade.fyers.in/api-login/redirect-uri/index.html"
    FYERS_ACCESS_TOKEN: str = ""
    BINANCE_API_KEY: str = ""
    BINANCE_API_SECRET: str = ""
    GEMINI_API_KEY: str = ""

    class Config:
        env_file = ".env"

settings = Settings()
