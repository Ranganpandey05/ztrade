from typing import Dict, Any

class RiskEngine:
    def __init__(self, max_drawdown_pct: float = 0.20):
        """
        Initialize RiskEngine with a maximum allowed drawdown percentage.
        Default is 20%.
        """
        self.max_drawdown_pct = max_drawdown_pct
        self.emergency_kill_switch_active = False
        
        # Drawdown tracking
        self.peak_capital = 0.0
        self.current_capital = 0.0
        
    def update_capital(self, current_capital: float):
        """
        Updates the current capital and peak capital to monitor drawdowns.
        """
        self.current_capital = current_capital
        if current_capital > self.peak_capital:
            self.peak_capital = current_capital
            
    def check_circuit_breaker(self) -> bool:
        """
        Returns True if the circuit breaker is triggered (trading should halt).
        """
        if self.emergency_kill_switch_active:
            return True
            
        if self.peak_capital <= 0:
            return False
            
        drawdown = (self.peak_capital - self.current_capital) / self.peak_capital
        if drawdown >= self.max_drawdown_pct:
            return True
            
        return False
        
    def trigger_emergency_kill_switch(self):
        """
        Halts all live trading signals immediately.
        """
        self.emergency_kill_switch_active = True
        
    def reset_emergency_kill_switch(self):
        """
        Resets the kill switch.
        """
        self.emergency_kill_switch_active = False
        
    def calculate_position_size(self, capital: float, risk_per_trade_pct: float, atr: float, multiplier: float = 1.0) -> float:
        """
        Computes position size based on User's capital, risk %, and volatility (ATR).
        
        Args:
            capital: Total capital available.
            risk_per_trade_pct: Percentage of capital to risk (e.g., 0.01 for 1%).
            atr: Average True Range (volatility measure).
            multiplier: ATR multiplier for stop loss.
            
        Returns:
            Number of shares/units to trade. Returns 0 if circuit breaker is active or ATR is 0.
        """
        if self.check_circuit_breaker() or atr <= 0:
            return 0.0
            
        # Amount of capital willing to lose on this trade
        risk_amount = capital * risk_per_trade_pct
        
        # Distance to stop loss based on ATR
        stop_loss_distance = atr * multiplier
        
        if stop_loss_distance <= 0:
            return 0.0
            
        position_size = risk_amount / stop_loss_distance
        return position_size
        
    def calculate_stop_loss(self, entry_price: float, atr: float, position_type: str = 'long', multiplier: float = 2.0) -> float:
        """
        Calculates the stop loss price based on entry price and ATR.
        
        Args:
            entry_price: The price at which the position was entered.
            atr: Average True Range.
            position_type: 'long' or 'short'.
            multiplier: ATR multiplier.
            
        Returns:
            Stop loss price.
        """
        if position_type.lower() == 'long':
            return entry_price - (atr * multiplier)
        elif position_type.lower() == 'short':
            return entry_price + (atr * multiplier)
        else:
            raise ValueError("position_type must be 'long' or 'short'")

if __name__ == '__main__':
    re = RiskEngine(max_drawdown_pct=0.1)
    re.update_capital(10000)
    print("Circuit breaker (no drawdown):", re.check_circuit_breaker())
    re.update_capital(8500)
    print("Circuit breaker (15% drawdown, 10% limit):", re.check_circuit_breaker())
    print("Position size:", re.calculate_position_size(10000, 0.01, 2.5, 2.0))
