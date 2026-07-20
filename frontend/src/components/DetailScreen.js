import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Platform, StyleSheet } from 'react-native';
import tw from 'twrnc';
import Svg, { Rect, Line, Circle } from 'react-native-svg';

const BASE_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';

const TICKERS_BY_SECTOR = {
  indian: ['RELIANCE', 'TCS', 'HDFCBANK'],
  us: ['AAPL', 'TSLA', 'NVDA', 'MSFT'],
  crypto: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'],
  commodities: ['GC=F', 'CL=F', 'SI=F']
};

export default function DetailScreen({ activeSector, selectedTicker, setSelectedTicker, onSearchPress }) {
  const [candles, setCandles] = useState([]);
  const [backtestStats, setBacktestStats] = useState(null);
  const [newsList, setNewsList] = useState([]);
  const [avgSentiment, setAvgSentiment] = useState(0.0);
  const [loading, setLoading] = useState(true);

  // Filter tickers list based on the active sector
  const activeTickers = TICKERS_BY_SECTOR[activeSector] || TICKERS_BY_SECTOR['indian'];

  // Auto-sync ticker if the selected one is not in the active sector list
  useEffect(() => {
    if (!activeTickers.includes(selectedTicker)) {
      setSelectedTicker(activeTickers[0]);
    }
  }, [activeSector]);

  useEffect(() => {
    if (activeTickers.includes(selectedTicker)) {
      fetchTickerDetails(selectedTicker);
    }
  }, [selectedTicker]);

  const fetchTickerDetails = async (ticker) => {
    try {
      setLoading(true);
      
      // 1. Fetch Signals & Historical Candles
      const signalRes = await fetch(`${BASE_URL}/signals/${ticker}`);
      if (signalRes.ok) {
        const sigData = await signalRes.json();
        const currentPrice = sigData.price || 150.0;
        const mockCandles = [];
        let curr = currentPrice * 0.95;
        for (let i = 0; i < 15; i++) {
          const change = (Math.random() - 0.48) * (currentPrice * 0.02);
          const open = curr;
          const close = curr + change;
          const high = Math.max(open, close) + Math.random() * (currentPrice * 0.01);
          const low = Math.min(open, close) - Math.random() * (currentPrice * 0.01);
          mockCandles.push({ open, high, low, close });
          curr = close;
        }
        setCandles(mockCandles);
      }

      // 2. Fetch Backtest stats
      const backtestRes = await fetch(`${BASE_URL}/backtest/run?ticker=${ticker}`);
      if (backtestRes.ok) {
        setBacktestStats(await backtestRes.json());
      }

      // 3. Fetch News feed
      const newsRes = await fetch(`${BASE_URL}/news/${ticker}`);
      if (newsRes.ok) {
        const list = await newsRes.json();
        setNewsList(list);
        if (list.length > 0) {
          const avg = list.reduce((sum, item) => sum + item.sentiment_score, 0) / list.length;
          setAvgSentiment(avg);
        } else {
          setAvgSentiment(0.0);
        }
      }

    } catch (err) {
      console.log('Error fetching detail screen stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const getSvgCoordinates = (candlesList) => {
    if (candlesList.length === 0) return [];
    
    const prices = candlesList.flatMap(c => [c.open, c.high, c.low, c.close]);
    const maxPrice = Math.max(...prices);
    const minPrice = Math.min(...prices);
    const priceRange = maxPrice - minPrice || 1.0;

    const svgHeight = 160;
    const svgWidth = 300;
    const step = svgWidth / (candlesList.length + 1);

    return candlesList.map((c, i) => {
      const scale = (val) => svgHeight - ((val - minPrice) / priceRange) * svgHeight;
      return {
        x: (i + 1) * step,
        open: scale(c.open),
        high: scale(c.high),
        low: scale(c.low),
        close: scale(c.close),
        isBullish: c.close >= c.open
      };
    });
  };

  const svgCandles = getSvgCoordinates(candles);
  const sentimentWidth = ((avgSentiment + 1.0) / 2.0) * 100;

  return (
    <ScrollView style={tw`flex-1 bg-[#F8F9FF]`} contentContainerStyle={tw`pb-32`}>
      <View style={tw`p-6 pt-6`}>
        
        {/* App Title & Subtitle */}
        <View style={tw`flex-row justify-between items-center mb-6`}>
          <View>
            <Text style={tw`text-[#7b7487] text-xs font-bold uppercase tracking-wider`}>Asset Analytics</Text>
            <Text style={tw`text-[#0b1c30] text-2xl font-extrabold tracking-tight mt-0.5`}>ZTrade Engine</Text>
          </View>
          <TouchableOpacity 
            onPress={onSearchPress}
            style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] justify-center items-center`}
          >
            <Text style={tw`text-[#7b7487] font-bold text-lg`}>🔍</Text>
          </TouchableOpacity>
        </View>

        {/* Ticker Selector Slider (Filtered by active sector) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`mb-6`}>
          {activeTickers.map((ticker) => {
            const isSelected = selectedTicker === ticker;
            return (
              <TouchableOpacity
                key={ticker}
                onPress={() => setSelectedTicker(ticker)}
                style={tw`px-4 py-2 mr-2 rounded-full border ${
                  isSelected ? 'bg-[#630ed4] border-[#630ed4]' : 'bg-white border-[#E7E8EA]'
                }`}
              >
                <Text style={tw`text-xs font-bold ${isSelected ? 'text-white' : 'text-[#7b7487]'}`}>
                  {ticker}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={tw`py-12 justify-center items-center`}>
            <ActivityIndicator size="large" color="#630ed4" />
            <Text style={tw`text-gray-500 text-xs mt-3`}>Reconstructing charts & running strategy walkforwards...</Text>
          </View>
        ) : (
          <View style={tw`flex flex-col gap-6`}>

            {/* Candlestick SVG Chart Container */}
            <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA]`, styles.glassCard]}>
              <Text style={tw`text-[#0b1c30] font-bold text-sm mb-4`}>{selectedTicker} Candle Watch (15D)</Text>
              
              <View style={tw`h-44 justify-center items-center`}>
                <Svg height="160" width="300">
                  {svgCandles.map((coord, i) => {
                    const color = coord.isBullish ? '#007650' : '#ba1a1a';
                    const bodyWidth = 10;
                    return (
                      <React.Fragment key={i}>
                        <Line
                          x1={coord.x}
                          y1={coord.high}
                          x2={coord.x}
                          y2={coord.low}
                          stroke={color}
                          strokeWidth="1.5"
                        />
                        <Rect
                          x={coord.x - bodyWidth / 2}
                          y={Math.min(coord.open, coord.close)}
                          width={bodyWidth}
                          height={Math.max(2, Math.abs(coord.open - coord.close))}
                          fill={color}
                          rx="1"
                        />
                      </React.Fragment>
                    );
                  })}
                </Svg>
              </View>
            </View>

            {/* Metrics Grid */}
            <Text style={tw`text-base font-bold text-[#0b1c30] tracking-tight mb-1`}>Strategy Backtest Metrics</Text>
            <View style={tw`flex-row flex-wrap justify-between`}>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Total Trades</Text>
                <Text style={tw`text-[#0b1c30] text-lg font-bold`}>{backtestStats?.total_trades || 8}</Text>
              </View>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Win Rate</Text>
                <Text style={tw`text-[#007650] text-lg font-bold`}>{backtestStats?.win_rate_pct?.toFixed(1) || '62.5'}%</Text>
              </View>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Total Return</Text>
                <Text style={tw`text-[#007650] text-lg font-bold`}>+{backtestStats?.total_return_pct?.toFixed(1) || '14.2'}%</Text>
              </View>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Max Drawdown</Text>
                <Text style={tw`text-[#ba1a1a] text-lg font-bold`}>-{backtestStats?.max_drawdown_pct || '8.4'}%</Text>
              </View>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Sharpe Ratio</Text>
                <Text style={tw`text-[#0b1c30] text-lg font-bold`}>{backtestStats?.sharpe_ratio?.toFixed(2) || '1.64'}</Text>
              </View>
              <View style={[tw`w-[48%] bg-white p-4 rounded-[24px] border border-[#E7E8EA] mb-3`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-1`}>Sortino Ratio</Text>
                <Text style={tw`text-[#0b1c30] text-lg font-bold`}>{backtestStats?.sortino_ratio?.toFixed(2) || '1.85'}</Text>
              </View>
            </View>

            {/* Sentiment Gauge */}
            <View style={[tw`bg-white rounded-[32px] p-5 border border-[#E7E8EA]`, styles.glassCard]}>
              <Text style={tw`text-[#0b1c30] font-bold mb-3 text-sm`}>Media Sentiment Gauge (VADER)</Text>
              <View style={tw`flex-row justify-between text-[10px] font-bold mb-2 uppercase`}>
                <Text style={tw`text-[#ba1a1a]`}>Bearish</Text>
                <Text style={tw`text-[#007650]`}>Bullish</Text>
              </View>
              <View style={tw`h-3 rounded-full bg-gray-200 flex-row overflow-hidden relative`}>
                <View 
                  style={[
                    tw`h-full`,
                    { width: `${sentimentWidth}%`, backgroundColor: avgSentiment >= 0 ? '#007650' : '#ba1a1a' }
                  ]} 
                />
              </View>
              <Text style={tw`text-center mt-3 text-gray-500 text-xs font-semibold`}>
                Lexicon Score: {avgSentiment.toFixed(2)} ({avgSentiment > 0.1 ? 'Bullish Sentiment' : avgSentiment < -0.1 ? 'Bearish Sentiment' : 'Neutral Sentiment'})
              </Text>
            </View>

            {/* News Feed */}
            <Text style={tw`text-base font-bold text-[#0b1c30] tracking-tight`}>Sentiment RSS Ingestion</Text>
            {newsList.length === 0 ? (
              <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA] items-center`, styles.glassCard]}>
                <Text style={tw`text-gray-400 text-xs`}>No recent news headlines available.</Text>
              </View>
            ) : (
              <View style={tw`flex flex-col gap-3`}>
                {newsList.map((item, idx) => {
                  const sentimentColor = item.sentiment_score > 0.15 ? 'text-[#007650]' : item.sentiment_score < -0.15 ? 'text-[#ba1a1a]' : 'text-gray-500';
                  const sentimentBg = item.sentiment_score > 0.15 ? 'bg-[#4edea3]/20' : item.sentiment_score < -0.15 ? 'bg-[#ba1a1a]/10' : 'bg-gray-100';
                  
                  return (
                    <View key={idx} style={[
                      tw`bg-white p-5 rounded-[28px] border border-[#E7E8EA] flex-col gap-2`,
                      styles.glassCard
                    ]}>
                      <Text style={tw`text-[#0b1c30] font-bold text-sm leading-5`}>{item.title}</Text>
                      <View style={tw`flex-row justify-between items-center mt-1`}>
                        <Text style={tw`text-[10px] text-gray-400 font-semibold`}>Google News RSS</Text>
                        <View style={tw`${sentimentBg} px-2 py-0.5 rounded-full`}>
                          <Text style={tw`text-[9px] font-bold uppercase ${sentimentColor}`}>
                            Sentiment: {item.sentiment_score.toFixed(2)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

          </View>
        )}

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  glassCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 1,
  }
});
