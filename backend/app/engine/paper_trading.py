import asyncio
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from ..db import Trade, Holding, User

class PaperTradingEngine:
    async def execute_trade(self, db: AsyncSession, trade: Trade) -> Trade:
        user = await db.get(User, trade.user_id)
        if not user:
            trade.status = "REJECTED"
            return trade
            
        total_cost = trade.quantity * trade.price
        
        if trade.action == "BUY":
            if user.cash < total_cost:
                trade.status = "REJECTED"
            else:
                user.cash -= total_cost
                
                stmt = select(Holding).where(Holding.user_id == user.id, Holding.ticker == trade.ticker)
                result = await db.execute(stmt)
                holding = result.scalar_one_or_none()
                
                if holding:
                    total_value = (holding.quantity * holding.avg_price) + total_cost
                    holding.quantity += trade.quantity
                    holding.avg_price = total_value / holding.quantity
                else:
                    holding = Holding(
                        user_id=user.id,
                        ticker=trade.ticker,
                        type=trade.type,
                        quantity=trade.quantity,
                        avg_price=trade.price
                    )
                    db.add(holding)
                    
                trade.status = "FILLED"
                
        elif trade.action == "SELL":
            stmt = select(Holding).where(Holding.user_id == user.id, Holding.ticker == trade.ticker)
            result = await db.execute(stmt)
            holding = result.scalar_one_or_none()
            
            if holding and holding.quantity >= trade.quantity:
                user.cash += total_cost
                holding.quantity -= trade.quantity
                if holding.quantity == 0:
                    await db.delete(holding)
                trade.status = "FILLED"
            else:
                trade.status = "REJECTED"
                
        await db.commit()
        await db.refresh(trade)
        return trade

paper_trading_engine = PaperTradingEngine()
