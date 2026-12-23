import httpx
import json
from typing import Dict, Any, List
from ..config import settings
from .rag_store import get_similar_examples

class ZBrainEngine:
    def __init__(self):
        self.api_url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"

    async def get_ai_recommendation(
        self,
        ticker: str,
        price: float,
        indicators: Dict[str, Any],
        news_items: List[Dict[str, Any]],
        risk_profile: str = "moderate"
    ) -> Dict[str, Any]:
        """
        Submits technical indicators and news sentiment to Gemini to get a structured JSON trading signal.
        """
        api_key = settings.GEMINI_API_KEY

        # Format indicators and news for the prompt
        indicators_str = json.dumps(indicators, indent=2)
        news_summary = "\n".join([
            f"- {item.get('title')} (Sentiment: {item.get('sentiment_score', 0.0)})"
            for item in news_items[:5]
        ])

        prompt = f"""
You are Z-Brain AI, the high-performance quant trading engine for ZTradeNeo.
Analyze the following market statistics and sentiment articles for {ticker} (Current Price: {price}):

TECHNICAL INDICATORS:
{indicators_str}

RECENT NEWS SENTIMENT:
{news_summary}

USER RISK PROFILE: {risk_profile}

Based on this data, make a trading recommendation. You must response with a valid, raw JSON object matching this schema:
{{
  "action": "BUY" | "SELL" | "HOLD",
  "confidence": float (between 0 and 100),
  "reasoning": "A concise 2-3 sentence analysis explaining technical breakout points and news sentiment alignment in plain English."
}}
Response ONLY with the raw JSON object. Do not include markdown code block syntax (like ```json).
"""

        # Attach similar historical examples (RAG) to the prompt to improve reasoning
        rag_examples = get_similar_examples(ticker, indicators, k=3)
        if rag_examples:
            rag_text = "\nSimilar historical scenarios:\n"
            for ex in rag_examples:
                rag_text += f"- Label: {ex.get('label')} | Outcome: {ex.get('outcome')} | Notes: {ex.get('notes')}\n"
            prompt = prompt + "\n" + rag_text

        # Fallback local rules method
        fallback_data = self._get_fallback_recommendation(ticker, price, indicators, news_items)

        if not settings.ENABLE_EXTERNAL_DATA or not api_key:
            return fallback_data

        try:
            payload = {
                "contents": [{
                    "parts": [{
                        "text": prompt
                    }]
                }],
                "generationConfig": {
                    "responseMimeType": "application/json"
                }
            }
            headers = {
                "Content-Type": "application/json", "x-goog-api-key": api_key
            }

            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    self.api_url,
                    json=payload,
                    headers=headers
                )

                if response.status_code == 200:
                    data = response.json()
                    text_content = data["candidates"][0]["content"]["parts"][0]["text"].strip()
                    parsed = json.loads(text_content)
                    if (parsed.get("action") not in ("BUY", "SELL", "HOLD")
                            or not 0 <= float(parsed.get("confidence")) <= 100
                            or not isinstance(parsed.get("reasoning"), str)):
                        return fallback_data
                    return {
                        "action": parsed.get("action", "HOLD").upper(),
                        "confidence": float(parsed.get("confidence", 50.0)),
                        "reasoning": parsed.get("reasoning", "Hold pattern recommended based on neutral indicators.")
                    }
                else:
                    print(f"Z-Brain: Gemini API returned status {response.status_code}. Using fallback rules.")
                    return fallback_data
        except Exception:
            print("Z-Brain: External analysis unavailable. Using local rules.")
            return fallback_data

    def _get_fallback_recommendation(
        self,
        ticker: str,
        price: float,
        indicators: Dict[str, Any],
        news_items: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Local rule-based generator used if Gemini API is offline/unconfigured."""
        rsi = indicators.get("rsi", 50.0)
        ema_short = indicators.get("ema_short", price)
        ema_long = indicators.get("ema_long", price)

        # Simple technical logic
        is_bullish_crossover = ema_short > ema_long
        is_oversold = rsi < 35
        is_overbought = rsi > 65

        avg_sentiment = 0.0
        if news_items:
            avg_sentiment = sum(n.get("sentiment_score", 0.0) for n in news_items) / len(news_items)

        # Decide action
        action = "HOLD"
        confidence = 50.0
        reasoning_parts = []

        if is_oversold or (is_bullish_crossover and avg_sentiment > 0.05):
            action = "BUY"
            confidence = 65.0 + min(30.0, (35.0 - rsi if is_oversold else 15.0) + (avg_sentiment * 30.0))
            reasoning_parts.append(f"Bullish indicator setup for {ticker}.")
            if is_oversold:
                reasoning_parts.append("RSI is currently oversold indicating minor reversal potential.")
            if is_bullish_crossover:
                reasoning_parts.append("Short term EMA crosses above long term indicating trend accumulation.")
            if avg_sentiment > 0.1:
                reasoning_parts.append("Positive media headlines support buying pressure.")
        elif is_overbought or (not is_bullish_crossover and avg_sentiment < -0.05):
            action = "SELL"
            confidence = 60.0 + min(35.0, (rsi - 65.0 if is_overbought else 15.0) - (avg_sentiment * 30.0))
            reasoning_parts.append(f"Bearish trend parameters detected for {ticker}.")
            if is_overbought:
                reasoning_parts.append("RSI shows overbought levels indicating exhaustion.")
            if avg_sentiment < -0.1:
                reasoning_parts.append("Sentiment scanner reports negative public sentiment filters.")
        else:
            reasoning_parts.append("Consolidation patterns dominate this asset timeframe.")
            reasoning_parts.append("Side-ways indicators show narrow volatility bands with no breakout support.")

        return {
            "action": action,
            "confidence": min(100.0, max(0.0, confidence)),
            "reasoning": " ".join(reasoning_parts)
        }

zbrain_engine = ZBrainEngine()
