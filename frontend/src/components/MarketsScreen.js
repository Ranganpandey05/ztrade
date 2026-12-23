import { authFetch } from '../services/auth';
import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Platform, StyleSheet, Image } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Rect, Circle } from 'react-native-svg';
import theme from '../theme';

import { BASE_URL } from '../endpoint';

// We'll fetch tickers dynamically from backend

export default function MarketsScreen({ activeSector, onTickerSelect, onSearchPress }) {
  const [userData, setUserData] = useState(null);
  const [holdings, setHoldings] = useState([]);
  const [tickers, setTickers] = useState([]);
  const [algoPicks, setAlgoPicks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUserData();
  }, []);

  useEffect(() => {
    // refetch tickers when sector changes
    fetchTickers();
  }, [activeSector]);

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const res = await authFetch(`${BASE_URL}/users/me`);
      if (res.ok) {
        setUserData(await res.json());
      }
      const holdingsRes = await authFetch(`${BASE_URL}/portfolio/holdings`);
      if (holdingsRes.ok) {
        setHoldings(await holdingsRes.json());
      }
    } catch (err) {
      console.log('Error fetching user data in MarketsScreen:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTickers = async () => {
    try {
      const res = await fetch(`${BASE_URL}/market/tickers?sector=${activeSector}`);
      if (res.ok) {
        const list = await res.json();
        setTickers(list || []);
        // build algo picks by fetching signals for top 2
        const top = (list || []).slice(0, 2);
        const picks = [];
        for (const t of top) {
          try {
            const sig = await authFetch(`${BASE_URL}/signals/${t.ticker}`);
            if (sig.ok) {
              const sdata = await sig.json();
              picks.push({ symbol: t.ticker, target: sdata.target?.toFixed(2) || '-', confidence: Math.round((sdata.confidence ?? 0)), color: '#a400b7' });
            } else {
              continue;
            }
          } catch (e) {
            continue;
          }
        }
        setAlgoPicks(picks);
      }
    } catch (err) {
      console.log('Failed to fetch tickers', err);
    }
  };

  const formatCurrency = (val) => {
    if (val === undefined || val === null) return 'P 0.00';
    return 'P ' + val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  };

  const calculateTotalWealth = () => {
    const cash = userData?.cash ?? 100000.0;
    let holdingsValue = 0.0;
    holdings.forEach(h => {
      const qty = h.quantity || h.qty || 0.0;
      const avg = h.avg_price || h.averagePrice || h.avgPrice || 0.0;
      holdingsValue += qty * avg;
    });
    return cash + holdingsValue;
  };

  const totalWealth = calculateTotalWealth();

  const activeIndices = tickers.slice(0,2).map((t, idx) => ({ id: String(idx+1), name: t.ticker, value: Number(t.price).toFixed(2), change: `${t.change_pct}%`, up: (t.change_pct||0) >= 0 }));
  const activeMovers = [...tickers].sort((a,b) => Math.abs(b.change_pct) - Math.abs(a.change_pct)).slice(0,2).map(t => ({ symbol: t.ticker, price: Number(t.price).toFixed(2), change: `${t.change_pct}%` }));
  const activeHighVol = tickers.slice(0,3).map(t => ({ symbol: t.ticker, price: Number(t.price).toFixed(2), change: `${t.change_pct}%`, volume: '-' }));
  const activeAlgoPicks = algoPicks;

  return (
    <ScrollView style={tw`flex-1 bg-[#F8F9FF]`} contentContainerStyle={tw`pb-32`}>
      <View style={tw`p-6 pt-6`}>

        {/* Top Title Section */}
        <View style={tw`flex-row justify-between items-center mb-6`}>
          <View style={tw`flex-row items-center`}>
            <View style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] flex-center overflow-hidden mr-3 border border-white`}>
              <Text style={{fontSize:22,fontWeight:"800"}}>Z</Text>
            </View>
            <View style={tw`flex-row items-center`}>
              <Text style={[tw`font-extrabold text-2xl tracking-tighter mr-1`, { color: theme.primary }]}>ZTrade</Text>
              <View style={tw`bg-[#7c3aed]/10 px-2 py-0.5 rounded-full`}>
                <Text style={[tw`font-bold text-[9px] uppercase tracking-wider`, { color: theme.primaryContainer }]}>
                  {activeSector === 'indian' ? 'NSE' : activeSector === 'us' ? 'US STOCKS' : activeSector === 'crypto' ? 'CRYPTO' : 'COMMODITY'}
                </Text>
              </View>
            </View>
          </View>
          <TouchableOpacity
            onPress={onSearchPress}
            style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] justify-center items-center`}
          >
            <Text style={[tw`font-bold text-lg`, { color: theme.outline }]}>🔍</Text>
          </TouchableOpacity>
        </View>

        {/* Wealth Overview Hero Card (Stitch Theme hero-mesh) */}
        <View style={tw`rounded-[32px] overflow-hidden p-8 mb-8 relative shadow-lg`}>
            <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="meshGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={theme.primaryContainer} />
                <Stop offset="50%" stopColor={theme.secondary} />
                <Stop offset="100%" stopColor={theme.tertiary || '#4edea3'} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#meshGrad)" />
          </Svg>
          <View style={tw`relative z-10`}>
                <Text style={tw`text-white/80 text-[11px] font-bold uppercase tracking-widest`}>Paper balance at cost</Text>
            {loading ? (
              <ActivityIndicator size="small" color="#FFF" style={tw`self-start mt-3`} />
            ) : (
              <Text style={tw`text-white text-4xl font-extrabold tracking-tight mt-1`}>
                {formatCurrency(totalWealth)}
              </Text>
            )}
            <View style={tw`flex-row items-center gap-2 mt-4 bg-white/20 px-3.5 py-1.5 rounded-full self-start`}>
              <Text style={tw`text-white text-xs font-semibold`}>Cash + holdings at cost</Text>
            </View>
          </View>
        </View>

        {/* Market Indices (Two Column Grid) */}
            <View style={tw`grid flex-row justify-between mb-8`}>
          {activeIndices.map((item) => (
            <View key={item.id} style={[
              tw`p-5 rounded-[28px] border bg-white border-[#E7E8EA] w-[47%] flex justify-between h-32 relative overflow-hidden`,
              styles.ceramicCard
            ]}>
              <View>
                <Text style={[tw`text-[10px] font-bold uppercase tracking-wider`, { color: theme.outline }]}>{item.name}</Text>
                <Text style={[tw`text-xl font-bold mt-1`, { color: theme.onSurface }]}>{item.value}</Text>
              </View>
              <View style={tw`flex-row items-center gap-1 mt-2`}>
                <Text style={[tw`text-xs font-bold`, { color: item.up ? '#007650' : '#ba1a1a' }]}>
                  {item.up ? '▲' : '▼'} {item.change}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Market Movers */}
        <View style={tw`flex-row justify-between items-end mb-4`}>
          <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>Market Movers</Text>
          <Text style={[tw`text-[11px] font-bold tracking-widest uppercase`, { color: '#630ed4' }]}>TOP 2 BY MOVE</Text>
        </View>
        <View style={tw`flex-row justify-between mb-8`}>
          {activeMovers.map((item, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => onTickerSelect(item.symbol)}
              style={[
                tw`p-5 rounded-[28px] bg-white border border-[#E7E8EA] w-[47%] flex flex-col gap-3`,
                styles.ceramicCard
              ]}
            >
              <View style={tw`flex-row justify-between items-start`}>
                <View style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] p-2 flex items-center justify-center`}>
                  <Text>{item.symbol[0]}</Text>
                </View>
                <View style={tw`bg-[#4edea3]/20 px-2 py-1 rounded`}>
                  <Text style={tw`text-[#007650] text-[10px] font-bold`}>{item.change}</Text>
                </View>
              </View>
              <View>
                <Text style={tw`text-[#0b1c30] text-base font-bold`}>{item.symbol}</Text>
                <Text style={tw`text-[#7b7487] text-xs mt-0.5`}>{item.price}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Sample tickers */}
        <View style={tw`flex-row justify-between items-end mb-4`}>
          <View style={tw`flex-row items-center`}>
            <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>Sample tickers</Text>
          </View>
          <Text style={tw`text-[10px] font-bold text-[#7b7487] uppercase tracking-wider`}>SAMPLE</Text>
        </View>
        <View style={tw`flex flex-col gap-3 mb-8`}>
          {activeHighVol.map((item, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => onTickerSelect(item.symbol)}
              style={[
                tw`p-4 flex-row items-center justify-between rounded-[24px] bg-white border border-[#E7E8EA]`,
                styles.ceramicCard
              ]}
            >
              <View style={tw`flex-row items-center gap-3`}>
                <View style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] flex items-center justify-center p-2`}>
                  <Text style={tw`text-[#630ed4] font-black text-sm`}>{item.symbol[0]}</Text>
                </View>
                <View>
                  <Text style={tw`text-[#0b1c30] font-bold text-sm`}>{item.symbol}</Text>
                  <View style={tw`flex-row items-center gap-2 mt-0.5`}>
                    <Text style={tw`text-[10px] text-[#7b7487] font-semibold`}>Paper quote</Text>
                    <View style={tw`bg-[#7c3aed]/10 px-1.5 py-0.5 rounded`}>
                      <Text style={[tw`text-[9px] font-bold uppercase`, { color: '#7c3aed' }]}>{item.tag}</Text>
                    </View>
                  </View>
                </View>
              </View>
              <View style={tw`items-end`}>
                <Text style={tw`text-[#0b1c30] font-bold text-sm`}>{item.price}</Text>
                <View style={tw`bg-[#4edea3]/20 px-1.5 py-0.5 rounded mt-1`}>
                  <Text style={tw`text-[#007650] text-[10px] font-bold`}>{item.change}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Algo Picks (Horizontal Carousel with SVG rings) */}
        <View style={tw`flex-row items-center gap-2 mb-4`}>
          <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>{userData ? 'Rule scores' : 'Sign in for rule scores'}</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={tw`-mx-6 px-6 mb-12`}>
          {activeAlgoPicks.map((item, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => onTickerSelect(item.symbol)}
              style={[
                tw`mr-4 p-5 rounded-[28px] bg-white border border-[#E7E8EA] w-52 flex-col gap-4 relative overflow-hidden`,
                styles.ceramicCard,
                { borderColor: `${item.color}30` }
              ]}
            >
              <View style={tw`flex-row justify-between items-start`}>
                <Text style={tw`text-[#0b1c30] text-lg font-bold`}>{item.symbol}</Text>

                {/* SVG Confidence Ring */}
                <View style={tw`w-10 h-10 items-center justify-center`}>
                  <Svg height="40" width="40" style={StyleSheet.absoluteFill}>
                    <Circle cx="20" cy="20" r="16" stroke="#E5EEFF" strokeWidth="3" fill="none" />
                    <Circle
                      cx="20"
                      cy="20"
                      r="16"
                      stroke={item.color}
                      strokeWidth="3"
                      fill="none"
                      strokeDasharray="100"
                      strokeDashoffset={100 - item.confidence}
                      strokeLinecap="round"
                    />
                  </Svg>
                  <Text style={[tw`font-bold text-[9px]`, { color: item.color }]}>{item.confidence}/100</Text>
                </View>
              </View>
              <View>
                <Text style={tw`text-[#7b7487] text-[10px] font-bold uppercase tracking-wider`}>Target price</Text>
                <Text style={tw`text-[#0b1c30] text-xl font-bold mt-0.5`}>{item.target}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ceramicCard: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 1,
  }
});
