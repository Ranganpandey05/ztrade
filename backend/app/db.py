from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base, Mapped, mapped_column
from sqlalchemy import Column, Integer, String, Float, DateTime, Boolean, ForeignKey, text
from datetime import datetime
from .config import settings

engine = create_async_engine(settings.DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    email = Column(String, unique=True, index=True, nullable=True)
    hashed_password = Column(String, nullable=True)
    cash = Column(Float, default=settings.DEFAULT_USER_FUNDS)
    peak_capital = Column(Float, default=settings.DEFAULT_USER_FUNDS)
    risk_profile = Column(String, default="moderate")
    drawdown_threshold = Column(Float, default=0.1)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class Holding(Base):
    __tablename__ = "holdings"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    ticker = Column(String, index=True)
    type = Column(String)  # 'stock' or 'crypto'
    quantity = Column(Float, default=0.0)
    avg_price = Column(Float, default=0.0)

class Trade(Base):
    __tablename__ = "trades"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    ticker = Column(String, index=True)
    type = Column(String)
    action = Column(String) # 'BUY' or 'SELL'
    quantity = Column(Float)
    price = Column(Float)
    stop_loss = Column(Float, nullable=True)
    status = Column(String) # 'PENDING', 'FILLED', 'REJECTED'
    timestamp = Column(DateTime, default=datetime.utcnow)

class Signal(Base):
    __tablename__ = "signals"
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    price = Column(Float)
    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    action = Column(String) # 'BUY', 'SELL', 'HOLD'
    confidence = Column(Float)
    reasoning = Column(String)
    stop_loss = Column(Float, nullable=True)
    target = Column(Float, nullable=True)

class RiskState(Base):
    __tablename__ = "risk_states"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True)
    current_drawdown = Column(Float, default=0.0)
    circuit_breaker_active = Column(Boolean, default=False)
    emergency_kill_switch_active = Column(Boolean, default=False)

class NewsItem(Base):
    __tablename__ = "news_items"
    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String, index=True)
    title = Column(String)
    source = Column(String)
    sentiment_score = Column(Float)
    timestamp = Column(DateTime, default=datetime.utcnow)

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        # Additive upgrade for local SQLite databases. Unowned legacy rows
        # remain unassigned, never mapped to a newly registered account.
        if conn.dialect.name == "sqlite":
            for table, columns in {
                "users": {"email": "TEXT", "hashed_password": "TEXT",
                          "cash": "REAL DEFAULT 100000", "peak_capital": "REAL DEFAULT 100000",
                          "risk_profile": "TEXT DEFAULT 'moderate'", "drawdown_threshold": "REAL DEFAULT 0.1",
                          "is_active": "INTEGER DEFAULT 1", "created_at": "DATETIME"},
                "risk_states": {"emergency_kill_switch_active": "INTEGER DEFAULT 0"},
                "signals": {"user_id": "INTEGER", "price": "REAL"},
            }.items():
                rows = await conn.execute(text(f"PRAGMA table_info({table})"))
                existing = {row[1] for row in rows}
                for column, declaration in columns.items():
                    if column not in existing:
                        await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {declaration}"))
