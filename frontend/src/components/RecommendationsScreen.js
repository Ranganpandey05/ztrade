import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Platform, StyleSheet, Alert } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';
import { getToken, authFetch } from '../services/auth';
import theme from '../theme';

import { BASE_URL } from '../endpoint';



export default function RecommendationsScreen({ activeSector, selectedTicker, setSelectedTicker }) {
  const [signal, setSignal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTickers, setActiveTickers] = useState([]);
  const [orderType, setOrderType] = useState('Market'); // Market | Limit
  const [quantity, setQuantity] = useState(1);
  const [limitPrice, setLimitPrice] = useState('');
  const [executing, setExecuting] = useState(false);

  // Risk Inputs
  const [triggerPrice, setTriggerPrice] = useState('');
  const [targetLevel, setTargetLevel] = useState('');
  const [stopLoss, setStopLoss] = useState('');


  // Auto-sync ticker if the selected one is not in the active sector list
  useEffect(() => {
    if (activeTickers.length > 0 && !activeTickers.includes(selectedTicker)) {
      setSelectedTicker(activeTickers[0]);
    }
  }, [activeSector]);

  useEffect(() => {
    // fetch tickers for sector
    const fetchTickers = async () => {
      try {
        const res = await fetch(`${BASE_URL}/market/tickers?sector=${activeSector}`);
        if (res.ok) {
          const list = await res.json();
          const mapped = (list || []).map(it => it.ticker || it.ticker);
          setActiveTickers(mapped);
          if (!mapped.includes(selectedTicker)) setSelectedTicker(mapped[0]);
        }
      } catch (e) {
        console.log('Failed to fetch tickers for recommendations', e);
      }
    };
    fetchTickers();
  }, [activeSector]);

  useEffect(() => {
    if (activeTickers.includes(selectedTicker)) {
      fetchSignalForTicker(selectedTicker);
    }
  }, [selectedTicker, activeTickers]);

  const fetchSignalForTicker = async (ticker) => {
    try {
      setLoading(true); setSignal(null);
      const res = await authFetch(`${BASE_URL}/signals/${ticker}`);
      if (res.ok) {
        const sigData = await res.json();
        setSignal(sigData);

        const currentPrice = sigData.price;
        setTriggerPrice(currentPrice.toFixed(2));
        setLimitPrice(currentPrice.toFixed(2));
        setTargetLevel(sigData.target?.toFixed(2) ?? '');
        setStopLoss(sigData.stop_loss?.toFixed(2) ?? '');
      }
    } catch (err) {
      console.log('Error fetching signal details:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!signal || signal.ticker !== selectedTicker || !['BUY','SELL'].includes(signal.action) || !(signal.price>0)) return;
    try {
      setExecuting(true);

      const priceVal = orderType === 'Market' ? (signal.price) : parseFloat(limitPrice);

      const orderPayload = {
        ticker: selectedTicker,
        type: activeSector === 'crypto' ? 'crypto' : activeSector === 'commodities' ? 'commodity' : 'stock',
        action: signal.action === 'SELL' ? 'SELL' : 'BUY',
        quantity: parseFloat(quantity),
        price: priceVal,
        stop_loss: parseFloat(stopLoss)
      };

      const token = await getToken();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await authFetch(`${BASE_URL}/trades/confirm`, {
        method: 'POST',
        headers,
        body: JSON.stringify(orderPayload)
      });

      if (res.ok) {
        const fill=await res.json();
        if (!['EXECUTED','FILLED'].includes(fill.status)) return Alert.alert('Paper status', fill.status);
        Alert.alert('Paper fill recorded', `Dispatched ${orderPayload.action} paper-trade for ${quantity} units of ${selectedTicker} at P ${priceVal.toFixed(2)}.`);
      } else {
        if (res.status === 401) {
          Alert.alert('Authentication Required', 'Please sign in to place orders.');
        } else {
          const errData = await res.json();
          Alert.alert('Execution Blocked', errData.detail || 'Risk circuit limits exceeded.');
        }
      }
    } catch (err) {
      Alert.alert('Network Error', 'Could not dispatch trade payload to backend.');
    } finally {
      setExecuting(false);
    }
  };

  const getRequiredMargin = () => {
    if (!signal) return 0;
    const priceVal = orderType === 'Market' ? (signal.price) : parseFloat(limitPrice || 0);
    return priceVal * quantity;
  };

  const formatCurrency = (val) => {
    return 'P ' + val.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  };

  const isHold = loading || signal?.ticker !== selectedTicker || !['BUY','SELL'].includes(signal?.action);
  const confidence = signal?.confidence ?? 0;

  return (
    <ScrollView style={tw`flex-1 bg-[#F8F9FF]`} contentContainerStyle={tw`pb-32`}>
      <View style={tw`p-6 pt-6`}>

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
            <Text style={tw`text-gray-500 text-xs mt-3`}>Retrieving target levels & volume profiles...</Text>
          </View>
        ) : (
          <View style={tw`flex flex-col gap-6`}>

            {/* Strategy Recommendation Card (Stitch Theme hero-mesh) */}
            <View style={tw`rounded-[32px] p-6 overflow-hidden relative shadow-lg`}>
              <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
                <Defs>
                  <LinearGradient id="heroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <Stop offset="0%" stopColor={theme.primaryContainer} />
                    <Stop offset="100%" stopColor={theme.secondary} />
                  </LinearGradient>
                </Defs>
                <Rect width="100%" height="100%" fill="url(#heroGrad)" />
              </Svg>

              <View style={tw`relative z-10`}>
                <View style={tw`flex-row items-center mb-3`}>
                  <View style={tw`bg-white/20 px-3 py-1 rounded-full`}>
                    <Text style={tw`text-white font-bold text-[10px] uppercase tracking-wider`}>Active Strategy</Text>
                  </View>
                </View>

                <Text style={tw`text-white text-2xl font-extrabold mb-1`}>
                  {isHold ? `Neutral Stance on ${selectedTicker}` : `${signal?.action === 'BUY' ? 'Bullish Breakout' : 'Bearish Drop'} on ${selectedTicker}`}
                </Text>

                <Text style={tw`text-white/80 text-xs leading-4 mb-6`}>
                  {signal?.reasoning || 'Select a symbol with an available paper signal.'}
                </Text>

                <View style={tw`flex-row justify-between items-end`}>
                  <View>
                    <Text style={tw`text-white/60 text-[9px] font-bold tracking-widest`}>RECOMMENDED ACTION</Text>
                    <View style={tw`bg-[#007650] px-4 py-2 rounded-full mt-1.5 flex-row items-center gap-1.5 shadow-sm`}>
                      <Text style={tw`text-white font-extrabold text-sm tracking-widest`}>
                        {signal?.action || 'HOLD'}
                      </Text>
                    </View>
                  </View>

                  <View style={tw`items-end`}>
                    <Text style={tw`text-white/60 text-[9px] font-bold tracking-widest`}>RULE SCORE</Text>
                    <Text style={tw`text-white font-black text-2xl mt-1`}>{confidence.toFixed(0)}%</Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Order Form Canvas */}
            <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA]`, styles.glassCard]}>
              <View style={tw`grid flex-row justify-between gap-4 mb-4`}>
                <View style={tw`w-[48%] flex-col gap-1.5`}>
                  <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>INSTRUMENT</Text>
                  <View style={tw`bg-gray-100 rounded-xl py-3 px-4`}>
                    <Text style={tw`text-[#0b1c30] font-bold text-sm`}>{selectedTicker}</Text>
                  </View>
                </View>
                <View style={tw`w-[48%] flex-col gap-1.5`}>
                  <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>ORDER TYPE</Text>
                  <View style={tw`flex-row bg-gray-100 p-1 rounded-xl`}>
                    {['Market'].map((type) => {
                      const isSelected = orderType === type;
                      return (
                        <TouchableOpacity
                          key={type}
                          onPress={() => setOrderType(type)}
                          style={tw`flex-1 py-1.5 rounded-lg items-center ${isSelected ? 'bg-white shadow-sm' : ''}`}
                        >
                          <Text style={tw`text-xs font-bold ${isSelected ? 'text-[#0b1c30]' : 'text-gray-400'}`}>
                            {type}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* Price & Lots Grid */}
              <View style={tw`flex-row justify-between items-center pt-4 border-t border-gray-100 mb-4`}>
                <View style={tw`w-[48%] flex-col gap-1.5`}>
                  <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>PRICE (P )</Text>
                  {orderType === 'Market' ? (
                    <View style={tw`bg-gray-100 rounded-xl py-3 px-4 opacity-60`}>
                      <Text style={tw`text-[#0b1c30] font-bold text-sm`}>
                        {signal?.price ? signal.price.toFixed(2) : '—'}
                      </Text>
                    </View>
                  ) : (
                    <TextInput
                      value={limitPrice}
                      onChangeText={setLimitPrice}
                      keyboardType="numeric"
                      style={tw`bg-gray-100 rounded-xl py-3 px-4 font-bold text-sm text-[#0b1c30]`}
                    />
                  )}
                </View>
                <View style={tw`w-[48%] flex-col gap-1.5`}>
                  <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>LOT QUANTITY</Text>
                  <View style={tw`flex-row items-center bg-gray-100 rounded-xl overflow-hidden justify-between`}>
                    <TouchableOpacity
                      onPress={() => setQuantity(q => Math.max(1, q - 1))}
                      style={tw`px-4 py-3 bg-gray-200/50`}
                    >
                      <Text style={tw`text-[#7b7487] font-bold`}>-</Text>
                    </TouchableOpacity>
                    <Text style={tw`font-bold text-sm text-[#0b1c30]`}>{quantity}</Text>
                    <TouchableOpacity
                      onPress={() => setQuantity(q => q + 1)}
                      style={tw`px-4 py-3 bg-gray-200/50`}
                    >
                      <Text style={tw`text-[#7b7487] font-bold`}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              {/* Margin calculations */}
              <View style={tw`flex-row justify-between items-center bg-gray-50 rounded-xl p-4 mt-2`}>
                <Text style={tw`text-[#7b7487] text-xs font-semibold`}>Required Margin</Text>
                <Text style={[tw`font-extrabold text-sm`, { color: '#630ed4' }]}>
                  {formatCurrency(getRequiredMargin())}
                </Text>
              </View>
            </View>

            {/* Advanced Risk Management Portal */}
            <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA]`, styles.glassCard]}>
              <View style={tw`flex-row items-center gap-2 mb-4`}>
                <Text style={tw`text-base font-bold text-[#0b1c30] tracking-tight`}>Risk Configuration</Text>
              </View>

              <View style={tw`flex flex-col gap-4`}>
                <View style={tw`flex-row justify-between`}>
                  <View style={tw`w-[48%] flex-col gap-1.5`}>
                    <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>TRIGGER (NOTE ONLY)</Text>
                    <View style={tw`relative justify-center`}>
                      <TextInput
                        value={triggerPrice}
                        onChangeText={setTriggerPrice}
                        keyboardType="numeric"
                        style={tw`bg-gray-100 rounded-xl py-3 px-4 font-semibold text-xs text-[#0b1c30] pr-18`}
                      />
                      <View style={tw`absolute right-2 bg-[#630ed4]/10 px-2 py-0.5 rounded-full`}>
                        <Text style={[tw`text-[8px] font-bold`, { color: '#630ed4' }]}>Z-Brain AI</Text>
                      </View>
                    </View>
                  </View>
                  <View style={tw`w-[48%] flex-col gap-1.5`}>
                    <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>TARGET (NOTE ONLY)</Text>
                    <View style={tw`relative justify-center`}>
                      <TextInput
                        value={targetLevel}
                        onChangeText={setTargetLevel}
                        keyboardType="numeric"
                        style={tw`bg-gray-100 rounded-xl py-3 px-4 font-semibold text-xs text-[#0b1c30] pr-18`}
                      />
                      <View style={tw`absolute right-2 bg-[#630ed4]/10 px-2 py-0.5 rounded-full`}>
                        <Text style={[tw`text-[8px] font-bold`, { color: '#630ed4' }]}>Z-Brain AI</Text>
                      </View>
                    </View>
                  </View>
                </View>

                <View style={tw`flex-col gap-1.5`}>
                  <Text style={tw`text-[#7b7487] text-[10px] font-bold tracking-wider`}>STOP (NOTE ONLY) (SL)</Text>
                  <View style={tw`relative justify-center`}>
                    <TextInput
                      value={stopLoss}
                      onChangeText={setStopLoss}
                      keyboardType="numeric"
                      style={tw`bg-gray-100 rounded-xl py-3 px-4 font-semibold text-xs text-[#0b1c30] pr-18`}
                    />
                    <View style={tw`absolute right-2 bg-[#630ed4]/10 px-2 py-0.5 rounded-full`}>
                      <Text style={[tw`text-[8px] font-bold`, { color: '#630ed4' }]}>Z-Brain AI</Text>
                    </View>
                  </View>
                </View>

                <Text style={{fontSize:13,color:'#625876'}}>Immediate simulated fill only. Use Strategy lab to replay a stop, target or news event.</Text>
              </View>
            </View>

            {/* Place Order Button */}
            <TouchableOpacity
              onPress={handlePlaceOrder}
              disabled={executing || isHold}
              style={[tw`rounded-[32px] py-4 items-center justify-center flex-row gap-2`, styles.matteButton, isHold && tw`opacity-50`]}
            >
              {executing ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <>
                  <Text style={tw`text-white font-bold text-lg`}>🚀</Text>
                  <Text style={tw`text-white font-bold text-base`}>Record paper fill</Text>
                </>
              )}
            </TouchableOpacity>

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
  },
  matteButton: {
    backgroundColor: '#630ed4',
    shadowColor: '#630ed4',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 6,
  }
});
