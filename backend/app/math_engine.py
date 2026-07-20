import pandas as pd
import numpy as np

def calculate_ema(data: pd.Series, period: int = 14) -> pd.Series:
    """Calculate Exponential Moving Average."""
    return data.ewm(span=period, adjust=False).mean()

def calculate_rsi(data: pd.Series, period: int = 14) -> pd.Series:
    """Calculate Relative Strength Index."""
    delta = data.diff()
    gain = delta.where(delta > 0, 0.0)
    loss = -delta.where(delta < 0, 0.0)
    
    avg_gain = gain.ewm(com=period - 1, min_periods=period).mean()
    avg_loss = loss.ewm(com=period - 1, min_periods=period).mean()
    
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    rsi = rsi.fillna(100.0) # Handle division by zero when loss is 0
    return rsi

def calculate_bollinger_bands(data: pd.Series, period: int = 20, num_std: float = 2.0):
    """Calculate Bollinger Bands (Upper, Middle, Lower)."""
    middle_band = data.rolling(window=period).mean()
    std_dev = data.rolling(window=period).std()
    upper_band = middle_band + (std_dev * num_std)
    lower_band = middle_band - (std_dev * num_std)
    return upper_band, middle_band, lower_band

def calculate_fibonacci_levels(high: float, low: float):
    """Calculate standard Fibonacci retracement levels."""
    diff = high - low
    levels = {
        '0.0': high,
        '23.6': high - 0.236 * diff,
        '38.2': high - 0.382 * diff,
        '50.0': high - 0.5 * diff,
        '61.8': high - 0.618 * diff,
        '78.6': high - 0.786 * diff,
        '100.0': low
    }
    return levels

def recognize_hammer(df: pd.DataFrame) -> pd.Series:
    """Recognize Hammer candlestick pattern. Returns boolean series."""
    body = abs(df['close'] - df['open'])
    lower_shadow = df[['open', 'close']].min(axis=1) - df['low']
    upper_shadow = df['high'] - df[['open', 'close']].max(axis=1)
    
    is_hammer = (lower_shadow >= 2 * body) & (upper_shadow <= body)
    return is_hammer

def recognize_shooting_star(df: pd.DataFrame) -> pd.Series:
    """Recognize Shooting Star candlestick pattern. Returns boolean series."""
    body = abs(df['close'] - df['open'])
    lower_shadow = df[['open', 'close']].min(axis=1) - df['low']
    upper_shadow = df['high'] - df[['open', 'close']].max(axis=1)
    
    is_shooting_star = (upper_shadow >= 2 * body) & (lower_shadow <= body)
    return is_shooting_star

def recognize_engulfing(df: pd.DataFrame) -> pd.Series:
    """Recognize Bullish (1) and Bearish (-1) Engulfing patterns. Returns Series."""
    engulfing = pd.Series(0, index=df.index)
    
    prev_close = df['close'].shift(1)
    prev_open = df['open'].shift(1)
    curr_close = df['close']
    curr_open = df['open']
    
    prev_bearish = prev_close < prev_open
    prev_bullish = prev_close > prev_open
    curr_bearish = curr_close < curr_open
    curr_bullish = curr_close > curr_open
    
    # Bullish Engulfing
    is_bullish_engulfing = prev_bearish & curr_bullish & (curr_open <= prev_close) & (curr_close >= prev_open)
    engulfing.loc[is_bullish_engulfing] = 1
    
    # Bearish Engulfing
    is_bearish_engulfing = prev_bullish & curr_bearish & (curr_open >= prev_close) & (curr_close <= prev_open)
    engulfing.loc[is_bearish_engulfing] = -1
    
    return engulfing

def technical_confidence_score(df: pd.DataFrame) -> pd.DataFrame:
    """
    Combine indicators into a confidence score (0 to 100) and recommendation.
    df must have 'open', 'high', 'low', 'close'.
    """
    df = df.copy()
    
    df['rsi'] = calculate_rsi(df['close'])
    df['ema_short'] = calculate_ema(df['close'], period=9)
    df['ema_long'] = calculate_ema(df['close'], period=21)
    upper, mid, lower = calculate_bollinger_bands(df['close'])
    
    hammer = recognize_hammer(df)
    shooting_star = recognize_shooting_star(df)
    engulfing = recognize_engulfing(df)
    
    score = pd.Series(50.0, index=df.index) # Neutral start
    
    # RSI Rules
    score += np.where(df['rsi'] < 30, 20, 0)
    score -= np.where(df['rsi'] > 70, 20, 0)
    
    # EMA Crossover Rules
    score += np.where(df['ema_short'] > df['ema_long'], 10, -10)
    
    # Bollinger Bands
    score += np.where(df['close'] < lower, 15, 0)
    score -= np.where(df['close'] > upper, 15, 0)
    
    # Candlesticks
    score += np.where(hammer, 15, 0)
    score -= np.where(shooting_star, 15, 0)
    score += np.where(engulfing == 1, 20, 0)
    score -= np.where(engulfing == -1, 20, 0)
    
    # Cap score
    score = score.clip(0, 100)
    
    recommendation = pd.Series('HOLD', index=df.index)
    recommendation.loc[score >= 70] = 'BUY'
    recommendation.loc[score <= 30] = 'SELL'
    
    df['confidence_score'] = score
    df['recommendation'] = recommendation
    return df
