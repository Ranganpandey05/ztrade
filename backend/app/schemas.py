from pydantic import BaseModel, ConfigDict
from typing import Optional, List
from datetime import datetime

class UserBase(BaseModel):
    name: str
    risk_profile: str = "moderate"
    drawdown_threshold: float = 0.1

class UserCreate(UserBase):
    pass

class UserResponse(UserBase):
    id: int
    cash: float
    peak_capital: float

    model_config = ConfigDict(from_attributes=True)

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
    action: str
    quantity: float
    price: float
    stop_loss: Optional[float] = None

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

    model_config = ConfigDict(from_attributes=True)

class NewsItemResponse(BaseModel):
    id: int
    ticker: str
    title: str
    source: str
    sentiment_score: float
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)
