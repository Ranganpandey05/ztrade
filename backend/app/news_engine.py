import urllib.request
import xml.etree.ElementTree as ET
import re
import ssl
from typing import List, Dict, Any

# Simple financial sentiment lexicon
POSITIVE_WORDS = {
    "up", "high", "higher", "gain", "gained", "gains", "profit", "profits", 
    "profitable", "surge", "surged", "jump", "jumped", "growth", "grow", 
    "growing", "beat", "beats", "positive", "bullish", "buy", "upgrade", 
    "upgraded", "dividend", "outperform", "soar", "soared", "boom"
}

NEGATIVE_WORDS = {
    "down", "low", "lower", "loss", "losses", "drop", "dropped", "fall", 
    "fell", "plunge", "plunged", "miss", "missed", "negative", "bearish", 
    "sell", "downgrade", "downgraded", "underperform", "crash", "crashed", 
    "slump", "slumped", "cut", "weak", "weakness"
}

def analyze_sentiment(text: str) -> float:
    """
    Analyzes sentiment of a text using a basic financial lexicon.
    Returns a score between -1.0 (strongly bearish) and +1.0 (strongly bullish).
    """
    if not text:
        return 0.0
        
    # Clean text
    text = text.lower()
    words = re.findall(r'\b\w+\b', text)
    
    if not words:
        return 0.0
        
    pos_count = sum(1 for word in words if word in POSITIVE_WORDS)
    neg_count = sum(1 for word in words if word in NEGATIVE_WORDS)
    
    total = pos_count + neg_count
    if total == 0:
        return 0.0
        
    score = (pos_count - neg_count) / total
    return score


class NewsEngine:
    def __init__(self):
        # Create unverified context to avoid SSL issues during basic scraping
        self.ssl_context = ssl._create_unverified_context()
        
    def fetch_news_for_ticker(self, ticker: str, max_items: int = 5) -> List[Dict[str, Any]]:
        """
        Fetches RSS news for a specific ticker from Google News.
        """
        url = f"https://news.google.com/rss/search?q={ticker}+stock&hl=en-US&gl=US&ceid=US:en"
        return self._fetch_rss(url, max_items)
        
    def fetch_macro_news(self, max_items: int = 5) -> List[Dict[str, Any]]:
        """
        Fetches macro economic news.
        """
        url = "https://news.google.com/rss/search?q=economy+finance+macro&hl=en-US&gl=US&ceid=US:en"
        return self._fetch_rss(url, max_items)
        
    def _fetch_rss(self, url: str, max_items: int) -> List[Dict[str, Any]]:
        results = []
        try:
            req = urllib.request.Request(
                url, 
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
            )
            with urllib.request.urlopen(req, context=self.ssl_context, timeout=5) as response:
                xml_data = response.read()
                
            root = ET.fromstring(xml_data)
            
            for item in root.findall('.//item')[:max_items]:
                title = item.findtext('title') or ""
                description = item.findtext('description') or ""
                link = item.findtext('link') or ""
                pubDate = item.findtext('pubDate') or ""
                
                # Combine title and description for sentiment
                combined_text = f"{title} {description}"
                sentiment_score = analyze_sentiment(combined_text)
                
                results.append({
                    "title": title,
                    "link": link,
                    "published": pubDate,
                    "sentiment_score": sentiment_score
                })
                
        except Exception as e:
            # Handle empty/failed gracefully
            print(f"Error fetching news from {url}: {e}")
            
        return results

if __name__ == '__main__':
    engine = NewsEngine()
    print("Macro News:", engine.fetch_macro_news(2))
    print("AAPL News:", engine.fetch_news_for_ticker("AAPL", 2))
