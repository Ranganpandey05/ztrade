import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, Platform, StyleSheet, Image } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Rect, Circle } from 'react-native-svg';

const BASE_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';

const INDICES_BY_SECTOR = {
  indian: [
    { id: '1', name: 'NIFTY 50', value: '22,419.55', change: '+124.30 (0.56%)', up: true },
    { id: '2', name: 'SENSEX', value: '73,738.45', change: '-45.20 (0.06%)', up: false },
  ],
  us: [
    { id: '1', name: 'NASDAQ 100', value: '16,230.15', change: '+112.40 (0.70%)', up: true },
    { id: '2', name: 'S&P 500', value: '5,110.30', change: '+22.50 (0.44%)', up: true },
  ],
  crypto: [
    { id: '1', name: 'BITCOIN DOM', value: '54.2%', change: '+0.15% Today', up: true },
    { id: '2', name: 'ETH GAS RATE', value: '35 Gwei', change: '-4.20% Today', up: false },
  ],
  commodities: [
    { id: '1', name: 'MCX GOLD', value: '₹71,350', change: '+210 (0.30%)', up: true },
    { id: '2', name: 'BRENT CRUDE', value: '$87.20', change: '-1.40 (1.58%)', up: false },
  ]
};

const MOVERS_BY_SECTOR = {
  indian: [
    { symbol: 'RELIANCE', name: 'Reliance Industries', price: '₹2,950.40', change: '+4.2%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' },
    { symbol: 'HDFCBANK', name: 'HDFC Bank Ltd', price: '₹1,530.15', change: '+3.8%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCaXdo5r7IsDk_AN_RxQ6A0846Wg0mmsyzn8iNBYwg_LaDae5oBdjTy5HioaNGV_MG8Db-2QWRXXPTcVqPCpi03q4Ww0BmhAwvXbuw754lFecZ0VT-1IHzI3AgH8XG5nA0Rv2rXGVUKDCCNMLn5aupQ0Ss1tZ_2uoBmchRxfR_dSbeWuih8Seut2WoEaNX31N9UFRt9AJXcOoLiJo49rJG7JItac0UVToCpJ2c6r9wo0RaDqnsZ_P9Dvw' },
  ],
  us: [
    { symbol: 'AAPL', name: 'Apple Inc.', price: '$175.50', change: '+1.1%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' },
    { symbol: 'TSLA', name: 'Tesla Inc.', price: '$180.20', change: '+4.1%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' }
  ],
  crypto: [
    { symbol: 'BTCUSDT', name: 'Bitcoin / USDT', price: '$65,400', change: '+2.5%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' },
    { symbol: 'ETHUSDT', name: 'Ethereum / USDT', price: '$3,520', change: '+1.8%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' }
  ],
  commodities: [
    { symbol: 'GC=F', name: 'Gold Futures', price: '$2,350', change: '+0.1%', up: true, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' },
    { symbol: 'CL=F', name: 'Crude Oil Futures', price: '$81.50', change: '-1.4%', up: false, logo: 'https://lh3.googleusercontent.com/aida-public/AB6AXuCcNilSdEDGTcxqy4N7_wJki0tCt4RIuxmNm6jm0HOj72vhl_iqPefmPnhjhXCFnfPAy_im53W5sL0lyvc7pxCX8IcahmtPsDmIQNAuxz9K3HXRxzPiDYe45nQzoaNlh8yr_3DP_gtNyFloLDN7JVKfMYaVW593i4HLqIrxEu1FuiBjENTpi6mzBYTSSGkYIol456dMmFpAT8Q9ncZfs89I4zGSJQ1WlrX9_MHNUqwnBxTjw3QRXp_BPQ' }
  ]
};

const HIGH_VOLUME_BY_SECTOR = {
  indian: [
    { symbol: 'ICICIBANK', volume: '18.2M', price: '₹1,102.45', change: '+2.45%', tag: 'Institutional', up: true },
    { symbol: 'AXISBANK', volume: '12.4M', price: '₹1,045.20', change: '+1.82%', tag: 'Accumulation', up: true },
    { symbol: 'SBIN', volume: '25.1M', price: '₹782.15', change: '+3.12%', tag: 'Market Maker', up: true }
  ],
  us: [
    { symbol: 'NVDA', volume: '42.1M', price: '$875.12', change: '-0.8%', tag: 'Institutional', up: false },
    { symbol: 'MSFT', volume: '19.4M', price: '$420.30', change: '+1.2%', tag: 'Accumulation', up: true },
    { symbol: 'AMZN', volume: '28.5M', price: '$180.15', change: '+0.5%', tag: 'Heavy Volume', up: true }
  ],
  crypto: [
    { symbol: 'SOLUSDT', volume: '82.4M', price: '$142.50', change: '-2.1%', tag: 'High Vol', up: false },
    { symbol: 'XRPUSDT', volume: '105.1M', price: '$0.52', change: '+1.0%', tag: 'Retail Spec', up: true },
    { symbol: 'DOGEUSDT', volume: '312.4M', price: '$0.14', change: '+8.4%', tag: 'Hype Momentum', up: true }
  ],
  commodities: [
    { symbol: 'SI=F', volume: '4.2K', price: '$29.20', change: '+1.2%', tag: 'Silver Futures', up: true },
    { symbol: 'NG=F', volume: '12.5K', price: '$1.85', change: '-3.1%', tag: 'Nat Gas Futures', up: false },
    { symbol: 'HG=F', volume: '1.4K', price: '$4.15', change: '+0.4%', tag: 'Copper Futures', up: true }
  ]
};

const ALGO_PICKS_BY_SECTOR = {
  indian: [
    { symbol: 'TCS', target: '₹4,200', confidence: 85, color: '#a400b7' },
    { symbol: 'INFY', target: '₹1,650', confidence: 72, color: '#007650' }
  ],
  us: [
    { symbol: 'MSFT', target: '$460', confidence: 81, color: '#a400b7' },
    { symbol: 'NVDA', target: '$980', confidence: 76, color: '#007650' }
  ],
  crypto: [
    { symbol: 'BTCUSDT', target: '$72,000', confidence: 91, color: '#a400b7' },
    { symbol: 'ETHUSDT', target: '$4,100', confidence: 84, color: '#007650' }
  ],
  commodities: [
    { symbol: 'GC=F', target: '$2,480', confidence: 79, color: '#a400b7' },
    { symbol: 'CL=F', target: '$88.50', confidence: 68, color: '#007650' }
  ]
};

export default function MarketsScreen({ activeSector, onTickerSelect, onSearchPress }) {
  const [userData, setUserData] = useState(null);
  const [holdings, setHoldings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${BASE_URL}/users/me`);
      if (res.ok) {
        setUserData(await res.json());
      }
      const holdingsRes = await fetch(`${BASE_URL}/portfolio/holdings`);
      if (holdingsRes.ok) {
        setHoldings(await holdingsRes.json());
      }
    } catch (err) {
      console.log('Error fetching user data in MarketsScreen:', err);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val) => {
    if (val === undefined || val === null) return '₹0.00';
    return '₹' + val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  };

  const calculateTotalWealth = () => {
    const cash = userData?.cash || 100000.0;
    let holdingsValue = 0.0;
    holdings.forEach(h => {
      const qty = h.quantity || h.qty || 0.0;
      const avg = h.avg_price || h.averagePrice || h.avgPrice || 0.0;
      holdingsValue += qty * avg;
    });
    return cash + holdingsValue;
  };

  const totalWealth = calculateTotalWealth();

  const activeIndices = INDICES_BY_SECTOR[activeSector] || [];
  const activeMovers = MOVERS_BY_SECTOR[activeSector] || [];
  const activeHighVol = HIGH_VOLUME_BY_SECTOR[activeSector] || [];
  const activeAlgoPicks = ALGO_PICKS_BY_SECTOR[activeSector] || [];

  return (
    <ScrollView style={tw`flex-1 bg-[#F8F9FF]`} contentContainerStyle={tw`pb-32`}>
      <View style={tw`p-6 pt-6`}>
        
        {/* Top Title Section */}
        <View style={tw`flex-row justify-between items-center mb-6`}>
          <View style={tw`flex-row items-center`}>
            <View style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] flex-center overflow-hidden mr-3 border border-white`}>
              <Image 
                source={{ uri: 'https://lh3.googleusercontent.com/aida-public/AB6AXuBtSIn3RXNfV1yj6jt2omlwpb0uunnQOyh8DkRFckB5bA6cO5WA8_hk8pxjZ-lDFX-A5BQVexWZQzC5H2eOJyC9G97f7kaQ545vEz_rSSeZlim9t7aaxaB_ESedfAOVvGT1S5IknrPDi5SVHIqSzcJujCvpo1f7ZaupXJcMiE0P9u-vG_u1fTSKLuS5YuqdbTOQPnvLdMQBu_GYH5hGVWs8ynDjXxjiiW_0C5tdffypG4bvhzxvAwID6A' }}
                style={tw`w-full h-full`}
              />
            </View>
            <View style={tw`flex-row items-center`}>
              <Text style={[tw`font-extrabold text-2xl tracking-tighter mr-1`, { color: '#630ed4' }]}>ZTrade</Text>
              <View style={tw`bg-[#7c3aed]/10 px-2 py-0.5 rounded-full`}>
                <Text style={[tw`font-bold text-[9px] uppercase tracking-wider`, { color: '#7c3aed' }]}>
                  {activeSector === 'indian' ? 'NSE' : activeSector === 'us' ? 'US STOCKS' : activeSector === 'crypto' ? 'CRYPTO' : 'COMMODITY'}
                </Text>
              </View>
            </View>
          </View>
          <TouchableOpacity 
            onPress={onSearchPress}
            style={tw`w-10 h-10 rounded-full bg-[#E5EEFF] justify-center items-center`}
          >
            <Text style={tw`text-[#7b7487] font-bold text-lg`}>🔍</Text>
          </TouchableOpacity>
        </View>

        {/* Wealth Overview Hero Card (Stitch Theme hero-mesh) */}
        <View style={tw`rounded-[32px] overflow-hidden p-8 mb-8 relative shadow-lg`}>
          <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="meshGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#7c3aed" />
                <Stop offset="50%" stopColor="#a400b7" />
                <Stop offset="100%" stopColor="#4edea3" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#meshGrad)" />
          </Svg>
          <View style={tw`relative z-10`}>
            <Text style={tw`text-white/80 text-[11px] font-bold uppercase tracking-widest`}>Total Portfolio Worth</Text>
            {loading ? (
              <ActivityIndicator size="small" color="#FFF" style={tw`self-start mt-3`} />
            ) : (
              <Text style={tw`text-white text-4xl font-extrabold tracking-tight mt-1`}>
                {formatCurrency(totalWealth)}
              </Text>
            )}
            <View style={tw`flex-row items-center gap-2 mt-4 bg-white/20 px-3.5 py-1.5 rounded-full self-start`}>
              <Text style={tw`text-white text-xs font-semibold`}>▲ +₹45,230 Today</Text>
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
                <Text style={tw`text-[#7b7487] text-[10px] font-bold uppercase tracking-wider`}>{item.name}</Text>
                <Text style={tw`text-[#0b1c30] text-xl font-bold mt-1`}>{item.value}</Text>
              </View>
              <View style={tw`flex-row items-center gap-1 mt-2`}>
                <Text style={tw`text-xs font-bold ${item.up ? 'text-[#007650]' : 'text-[#ba1a1a]'}`}>
                  {item.up ? '▲' : '▼'} {item.change}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Market Movers */}
        <View style={tw`flex-row justify-between items-end mb-4`}>
          <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>Market Movers</Text>
          <Text style={[tw`text-[11px] font-bold tracking-widest uppercase`, { color: '#630ed4' }]}>SEE ALL</Text>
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
                  <Image source={{ uri: item.logo }} style={tw`w-full h-full rounded-full`} resizeMode="contain" />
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

        {/* High Volume Movers */}
        <View style={tw`flex-row justify-between items-end mb-4`}>
          <View style={tw`flex-row items-center`}>
            <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>High Volume Movers</Text>
          </View>
          <Text style={tw`text-[10px] font-bold text-[#7b7487] uppercase tracking-wider`}>MARKET MAKERS</Text>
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
                    <Text style={tw`text-[10px] text-[#7b7487] font-semibold`}>VOL: {item.volume}</Text>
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
          <Text style={tw`text-lg font-bold text-[#0b1c30] tracking-tight`}>Algo Picks</Text>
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
                  <Text style={[tw`font-bold text-[9px]`, { color: item.color }]}>{item.confidence}%</Text>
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
