import pandas as pd
import numpy as np
from typing import Callable, Dict, Any

class Backtester:
    def __init__(self, initial_capital: float = 10000.0, commission: float = 0.0):
        self.initial_capital = initial_capital
        self.commission = commission

    def run_backtest(self, df: pd.DataFrame, strategy_func: Callable[[pd.DataFrame], pd.Series], risk_free_rate: float = 0.0) -> Dict[str, Any]:
        """
        Runs backtest given a strategy function that returns positions (1 for long, 0 for neutral, -1 for short).
        Returns a dictionary of performance metrics.
        """
        df = df.copy()
        
        # Ensure strategy function returns a series of positions
        df['position'] = strategy_func(df)
        
        # Calculate daily returns
        df['daily_return'] = df['close'].pct_change()
        
        # Strategy returns (position from previous day applied to today's return)
        df['strategy_return'] = df['position'].shift(1) * df['daily_return']
        
        # Account for commission on position changes
        df['trade'] = df['position'].diff().fillna(0) != 0
        df.loc[df['trade'], 'strategy_return'] -= self.commission
        
        # Cumulative returns
        df['strategy_return'] = df['strategy_return'].fillna(0)
        df['cumulative_return'] = (1 + df['strategy_return']).cumprod()
        df['portfolio_value'] = self.initial_capital * df['cumulative_return']
        
        # Metrics
        total_return = df['cumulative_return'].iloc[-1] - 1 if len(df) > 0 else 0
        
        # Drawdown
        rolling_max = df['cumulative_return'].cummax()
        drawdown = (df['cumulative_return'] - rolling_max) / rolling_max
        max_drawdown = drawdown.min()
        
        # Win Rate
        winning_days = (df['strategy_return'] > 0).sum()
        losing_days = (df['strategy_return'] < 0).sum()
        win_rate = winning_days / (winning_days + losing_days) if (winning_days + losing_days) > 0 else 0
        
        # Sharpe and Sortino (assuming daily data, annualized = 252 days)
        annualized_return = df['strategy_return'].mean() * 252
        annualized_vol = df['strategy_return'].std() * np.sqrt(252)
        
        sharpe_ratio = (annualized_return - risk_free_rate) / annualized_vol if annualized_vol != 0 else 0
        
        downside_returns = df.loc[df['strategy_return'] < 0, 'strategy_return']
        annualized_downside_vol = downside_returns.std() * np.sqrt(252)
        sortino_ratio = (annualized_return - risk_free_rate) / annualized_downside_vol if annualized_downside_vol != 0 and not np.isnan(annualized_downside_vol) else 0
        
        metrics = {
            'initial_capital': self.initial_capital,
            'final_portfolio_value': self.initial_capital * (1 + total_return),
            'total_return': total_return,
            'max_drawdown': max_drawdown,
            'win_rate': win_rate,
            'sharpe_ratio': sharpe_ratio,
            'sortino_ratio': sortino_ratio,
            'total_trades': df['trade'].sum()
        }
        
        return metrics

    def run_walk_forward(self, df: pd.DataFrame, strategy_func: Callable[[pd.DataFrame], pd.Series], train_size: int, test_size: int) -> Dict[str, Any]:
        """
        Runs walk-forward optimization/testing.
        """
        results = []
        n_samples = len(df)
        
        for start in range(0, n_samples - train_size - test_size + 1, test_size):
            train_start = start
            train_end = start + train_size
            test_start = train_end
            test_end = test_start + test_size
            
            # Here you might optimize parameters on train_df, but for this simple simulator we just run on test
            test_df = df.iloc[test_start:test_end]
            
            # Run backtest on test window
            if len(test_df) > 0:
                metrics = self.run_backtest(test_df, strategy_func)
                results.append(metrics)
                
        # Aggregate results
        if not results:
            return {}
            
        avg_metrics = {k: np.mean([r[k] for r in results if not np.isnan(r[k])]) for k in results[0].keys()}
        return avg_metrics
