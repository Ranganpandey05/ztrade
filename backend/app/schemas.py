from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List
from datetime import datetime

class UserBase(BaseModel):
    name: str
    risk_profile: str = "moderate"
    drawdown_threshold: float = Field(0.1, gt=0, le=1)


class UserCreate(UserBase):
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+$")
    password: str = Field(min_length=8, max_length=256)


class UserResponse(UserBase):
    id: int
    email: Optional[str] = None
    cash: float
    peak_capital: float

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    sub: Optional[str] = None

class HoldingResponse(BaseModel):
    id: int
    user_id: int
    ticker: str
    type: str
    quantity: float
    avg_price: float

    model_config = ConfigDict(from_attributes=True)

class TradeCreate(BaseModel):
    ticker: str
    type: str
    action: str = Field(pattern=r"(?i)^(BUY|SELL)$")
    quantity: float = Field(gt=0, le=1e12, allow_inf_nan=False)
    price: float = Field(gt=0, le=1e12, allow_inf_nan=False)
    stop_loss: Optional[float] = Field(None, gt=0, allow_inf_nan=False)

class TradeResponse(TradeCreate):
    id: int
    user_id: int
    status: str
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)

class SignalResponse(BaseModel):
    id: int
    ticker: str
    timestamp: datetime
    action: str
    price: float
    confidence: float
    reasoning: str
    stop_loss: Optional[float] = None
    target: Optional[float] = None

    model_config = ConfigDict(from_attributes=True)

class RiskStateResponse(BaseModel):
    id: int
    user_id: int
    current_drawdown: float
    circuit_breaker_active: bool
    emergency_kill_switch_active: bool

    model_config = ConfigDict(from_attributes=True)

class NewsItemResponse(BaseModel):
    id: int
    ticker: str
    title: str
    source: str
    sentiment_score: float
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)
