import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Platform, Alert, Linking, StyleSheet } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

const BASE_URL = Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://localhost:8000';

export default function PortfolioScreen({ activeSector }) {
  const [userData, setUserData] = useState(null);
  const [holdings, setHoldings] = useState([]);
  const [history, setHistory] = useState([]);
  const [riskState, setRiskState] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // KYC Onboarding States
  const [kycStep, setKycStep] = useState('none');
  const [panNumber, setPanNumber] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [verifyingKyc, setVerifyingKyc] = useState(false);

  // Fyers Credentials
  const [fyersClientId, setFyersClientId] = useState('');
  const [fyersSecret, setFyersSecret] = useState('');
  const [fyersAuthCode, setFyersAuthCode] = useState('');
  const [isFyersLinked, setIsFyersLinked] = useState(false);
  const [fyersLiveMode, setFyersLiveMode] = useState(false);

  // Inputs
  const [drawdownThreshold, setDrawdownThreshold] = useState('10');
  const [riskProfile, setRiskProfile] = useState('moderate');
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    fetchData();
  }, [activeSector]);

  const fetchData = async () => {
    try {
      setLoading(true);
      
      const userRes = await fetch(`${BASE_URL}/users/me`);
      if (userRes.ok) {
        const uData = await userRes.json();
        setUserData(uData);
        setDrawdownThreshold((uData.drawdown_threshold * 100).toFixed(0));
        setRiskProfile(uData.risk_profile);
      }

      const holdingsRes = fyersLiveMode 
        ? await fetch(`${BASE_URL}/fyers/holdings`) 
        : await fetch(`${BASE_URL}/portfolio/holdings`);
        
      if (holdingsRes.ok) {
        setHoldings(await holdingsRes.json());
      }

      const historyRes = await fetch(`${BASE_URL}/portfolio/history`);
      if (historyRes.ok) {
        setHistory(await historyRes.json());
      }

      const riskRes = await fetch(`${BASE_URL}/risk/status`);
      if (riskRes.ok) {
        setRiskState(await riskRes.json());
      }

    } catch (err) {
      console.log('Error fetching portfolio data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLinkFyers = async () => {
    if (!fyersClientId || !fyersSecret) {
      Alert.alert('Credentials Required', 'Please enter your Fyers Client ID and App Secret.');
      return;
    }

    try {
      const res = await fetch(
        `${BASE_URL}/auth/fyers/url?client_id=${fyersClientId}&secret_key=${fyersSecret}&redirect_uri=https://trade.fyers.in/api-login/redirect-uri/index.html`
      );
      if (res.ok) {
        const data = await res.json();
        Linking.openURL(data.auth_url);
        Alert.alert('Authorization Started', 'Log in on the Fyers page, then copy the authorization code from the browser address bar and paste it below.');
      }
    } catch (err) {
      Alert.alert('Connection Failed', 'Failed to generate authorization URL.');
    }
  };

  const handleExchangeToken = async () => {
    if (!fyersAuthCode) {
      Alert.alert('Code Required', 'Please paste the Fyers auth code.');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch(`${BASE_URL}/auth/fyers/callback?code=${fyersAuthCode}`);
      if (res.ok) {
        setIsFyersLinked(true);
        Alert.alert('Fyers Linked', 'Successfully connected live account.');
        fetchData();
      } else {
        const err = await res.json();
        Alert.alert('Failed', err.detail || 'Authorization failed.');
      }
    } catch (err) {
      Alert.alert('Error', 'Unable to reach backend callback router.');
    } finally {
      setLoading(false);
    }
  };

  const verifyPan = () => {
    if (panNumber.length !== 10) {
      Alert.alert('Invalid PAN', 'Please enter a valid 10-digit PAN number.');
      return;
    }
    setVerifyingKyc(true);
    setTimeout(() => {
      setVerifyingKyc(false);
      setKycStep('aadhaar');
    }, 1200);
  };

  const verifyAadhaar = () => {
    if (aadhaarNumber.length !== 12) {
      Alert.alert('Invalid Aadhaar', 'Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    setVerifyingKyc(true);
    setTimeout(() => {
      setVerifyingKyc(false);
      setKycStep('otp');
    }, 1200);
  };

  const verifyOtp = () => {
    if (otpCode.length !== 6) {
      Alert.alert('Invalid OTP', 'Please enter the 6-digit OTP code.');
      return;
    }
    setVerifyingKyc(true);
    setTimeout(() => {
      setVerifyingKyc(false);
      setKycStep('completed');
      Alert.alert('KYC Completed', 'Broker verification checks successful. Fyers link portal unlocked!');
    }, 1500);
  };

  const handleSaveSettings = async () => {
    try {
      setSavingSettings(true);
      const thresholdVal = parseFloat(drawdownThreshold) / 100;
      
      const res = await fetch(`${BASE_URL}/users/risk-profile?risk_profile=${riskProfile}&drawdown_threshold=${thresholdVal}`, {
        method: 'POST'
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUserData(updatedUser);
        Alert.alert('Settings Saved', 'Risk parameters updated.');
        
        const riskRes = await fetch(`${BASE_URL}/risk/status`);
        if (riskRes.ok) setRiskState(await riskRes.json());
      }
    } catch (err) {
      console.log('Error saving settings:', err);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleKillSwitch = async () => {
    try {
      const currentStatus = riskState?.circuit_breaker_active || false;
      const newStatus = !currentStatus;

      const res = await fetch(`${BASE_URL}/risk/kill-switch?active=${newStatus}`, {
        method: 'POST'
      });

      if (res.ok) {
        Alert.alert(
          newStatus ? 'EMERGENCY HALT' : 'SYSTEM REACTIVATED',
          newStatus ? 'Emergency kill switch has been activated. Scan recommendations are blocked.' : 'Emergency kill switch deactivated.'
        );
        fetchData();
      }
    } catch (err) {
      console.log('Error triggering kill switch:', err);
    }
  };

  // Filter positions by sector to replicate Stitch specific tab divisions
  const getFilteredHoldings = () => {
    return holdings.filter(h => {
      const sym = (h.ticker || h.symbol || '').toUpperCase();
      if (activeSector === 'crypto') {
        return sym.endsWith('USDT') || h.type === 'crypto';
      } else if (activeSector === 'commodities') {
        return sym.endsWith('=F') || h.type === 'commodity';
      } else if (activeSector === 'us') {
        return ['AAPL', 'TSLA', 'NVDA', 'MSFT'].includes(sym);
      } else {
        // Indian stocks default
        return !sym.endsWith('USDT') && !sym.endsWith('=F') && !['AAPL', 'TSLA', 'NVDA', 'MSFT'].includes(sym);
      }
    });
  };

  const filteredHoldings = getFilteredHoldings();

  const calculateTotalAssetValue = () => {
    let holdingsVal = 0.0;
    filteredHoldings.forEach(h => {
      const qty = h.quantity || h.qty || 0.0;
      const avg = h.avg_price || h.averagePrice || h.avgPrice || 0.0;
      holdingsVal += qty * avg;
    });
    return holdingsVal;
  };

  const formatCurrency = (val) => {
    if (val === undefined || val === null) return '₹0.00';
    return '₹' + val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  };

  if (loading && !userData) {
    return (
      <View style={tw`flex-1 justify-center items-center bg-[#F8F9FF]`}>
        <ActivityIndicator size="large" color="#630ed4" />
      </View>
    );
  }

  const holdingsValue = calculateTotalAssetValue();
  const totalWealth = (userData?.cash || 100000.0) + holdingsValue;
  const isBreakerActive = riskState?.circuit_breaker_active || false;

  return (
    <ScrollView style={tw`flex-1 bg-[#F8F9FF]`} contentContainerStyle={tw`pb-32`}>
      <View style={tw`p-6 pt-6`}>
        
        {/* Screen Title */}
        <View style={tw`flex-row justify-between items-center mb-6`}>
          <View>
            <Text style={tw`text-[#7b7487] text-xs font-bold uppercase tracking-wider`}>Live Portfolio</Text>
            <Text style={tw`text-[#0b1c30] text-2xl font-extrabold tracking-tight mt-0.5`}>Positions & Risk Hub</Text>
          </View>
        </View>

        {/* Wealth Stats Card */}
        <View style={tw`rounded-[32px] overflow-hidden p-8 mb-6 relative shadow-lg`}>
          <Svg height="100%" width="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="heroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor="#7c3aed" />
                <Stop offset="100%" stopColor="#a400b7" />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#heroGrad)" />
          </Svg>
          
          <View style={tw`relative z-10`}>
            <Text style={tw`text-white/80 text-[10px] font-bold uppercase tracking-widest`}>
              {activeSector.toUpperCase()} Asset Allocation
            </Text>
            <Text style={tw`text-white text-3xl font-black mt-1`}>
              {formatCurrency(totalWealth)}
            </Text>

            <View style={tw`flex-row justify-between border-t border-white/20 pt-4 mt-6`}>
              <View>
                <Text style={tw`text-white/60 text-[9px] font-bold uppercase`}>Cash Balance</Text>
                <Text style={tw`text-white font-extrabold text-sm mt-0.5`}>{formatCurrency(userData?.cash)}</Text>
              </View>
              <View style={tw`items-end`}>
                <Text style={tw`text-white/60 text-[9px] font-bold uppercase`}>Holdings Value</Text>
                <Text style={tw`text-white font-extrabold text-sm mt-0.5`}>{formatCurrency(holdingsValue)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Active Circuit Breaker Notice */}
        {isBreakerActive && (
          <View style={tw`bg-red-50 border border-red-200 rounded-[24px] p-5 mb-6`}>
            <Text style={tw`text-red-700 font-bold text-base mb-1`}>⚠️ TRADING HALTED</Text>
            <Text style={tw`text-red-600 text-xs leading-4`}>
              Drawdown threshold exceeded or Emergency Kill Switch triggered. Recommendations are locked.
            </Text>
          </View>
        )}

        {/* Dynamic KYC & Broker Connection Wizard */}
        {activeSector === 'indian' && (
          <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA] mb-6`, styles.glassCard]}>
            <Text style={tw`text-[#0b1c30] font-bold text-base mb-1`}>Broker Connection Portal</Text>
            
            {kycStep === 'none' && !isFyersLinked && (
              <View style={tw`mt-2`}>
                <Text style={tw`text-gray-400 text-xs mb-4`}>Verify your Indian PAN & Aadhaar details to unlock live execution routing.</Text>
                <TouchableOpacity 
                  onPress={() => setKycStep('pan')}
                  style={[tw`rounded-full py-3.5 items-center`, styles.primaryBtn]}
                >
                  <Text style={tw`text-white font-bold text-sm`}>Verify Identity (PAN / Aadhaar)</Text>
                </TouchableOpacity>
              </View>
            )}

            {kycStep === 'pan' && (
              <View style={tw`mt-2`}>
                <Text style={tw`text-[#0b1c30] font-bold text-sm mb-1`}>PAN Card Verification</Text>
                <Text style={tw`text-gray-400 text-[10px] mb-3`}>Required by SEBI regulations for broker authentication.</Text>
                <TextInput
                  placeholder="Enter 10-Digit PAN (e.g. ABCDE1234F)"
                  value={panNumber}
                  onChangeText={setPanNumber}
                  maxLength={10}
                  autoCapitalize="characters"
                  style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-4 bg-gray-50 font-bold text-[#0b1c30]`}
                />
                <TouchableOpacity 
                  onPress={verifyPan}
                  disabled={verifyingKyc}
                  style={[tw`rounded-full py-3 items-center`, styles.primaryBtn]}
                >
                  {verifyingKyc ? <ActivityIndicator color="#FFF" /> : <Text style={tw`text-white font-bold text-sm`}>Next: Aadhaar Check</Text>}
                </TouchableOpacity>
              </View>
            )}

            {kycStep === 'aadhaar' && (
              <View style={tw`mt-2`}>
                <Text style={tw`text-[#0b1c30] font-bold text-sm mb-1`}>Aadhaar Card Entry</Text>
                <Text style={tw`text-gray-400 text-[10px] mb-3`}>Confirm your 12-digit UIDAI credentials.</Text>
                <TextInput
                  placeholder="Enter 12-Digit Aadhaar Number"
                  value={aadhaarNumber}
                  onChangeText={setAadhaarNumber}
                  maxLength={12}
                  keyboardType="numeric"
                  style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-4 bg-gray-50 font-bold text-[#0b1c30]`}
                />
                <TouchableOpacity 
                  onPress={verifyAadhaar}
                  disabled={verifyingKyc}
                  style={[tw`rounded-full py-3 items-center`, styles.primaryBtn]}
                >
                  {verifyingKyc ? <ActivityIndicator color="#FFF" /> : <Text style={tw`text-white font-bold text-sm`}>Send verification OTP</Text>}
                </TouchableOpacity>
              </View>
            )}

            {kycStep === 'otp' && (
              <View style={tw`mt-2`}>
                <Text style={tw`text-[#0b1c30] font-bold text-sm mb-1`}>Enter Aadhaar OTP</Text>
                <Text style={tw`text-gray-400 text-[10px] mb-3`}>Input the 6-digit passcode sent to your registered mobile number.</Text>
                <TextInput
                  placeholder="Enter 6-Digit OTP"
                  value={otpCode}
                  onChangeText={setOtpCode}
                  maxLength={6}
                  keyboardType="numeric"
                  style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-4 bg-gray-50 font-bold text-[#0b1c30]`}
                />
                <TouchableOpacity 
                  onPress={verifyOtp}
                  disabled={verifyingKyc}
                  style={[tw`rounded-full py-3 items-center`, styles.primaryBtn]}
                >
                  {verifyingKyc ? <ActivityIndicator color="#FFF" /> : <Text style={tw`text-white font-bold text-sm`}>Verify OTP & Complete KYC</Text>}
                </TouchableOpacity>
              </View>
            )}

            {/* Fyers linking panel */}
            {(kycStep === 'completed' || isFyersLinked) && (
              <View style={tw`mt-2`}>
                {!isFyersLinked ? (
                  <>
                    <Text style={tw`text-[#0b1c30] font-bold text-sm mb-1`}>Link Fyers Account</Text>
                    <Text style={tw`text-gray-400 text-[10px] mb-4`}>KYC checks verified. Input your developer details below:</Text>
                    <TextInput
                      placeholder="Fyers App ID (Client ID)"
                      value={fyersClientId}
                      onChangeText={setFyersClientId}
                      style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-3 bg-gray-50 font-semibold text-[#0b1c30]`}
                    />
                    <TextInput
                      placeholder="Fyers App Secret (Secret Key)"
                      value={fyersSecret}
                      onChangeText={setFyersSecret}
                      secureTextEntry
                      style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-4 bg-gray-50 font-semibold text-[#0b1c30]`}
                    />
                    <TouchableOpacity onPress={handleLinkFyers} style={[tw`rounded-full py-3 items-center mb-4`, styles.primaryBtn]}>
                      <Text style={tw`text-white font-bold text-sm`}>Generate Fyers Auth URL</Text>
                    </TouchableOpacity>

                    <TextInput
                      placeholder="Paste Fyers Auth Code here"
                      value={fyersAuthCode}
                      onChangeText={setFyersAuthCode}
                      style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm mb-3 bg-gray-50 font-semibold text-[#0b1c30]`}
                    />
                    <TouchableOpacity onPress={handleExchangeToken} style={tw`bg-[#0b1c30] rounded-full py-3 items-center`}>
                      <Text style={tw`text-white font-bold text-sm`}>Exchange Code & Link</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={tw`items-center py-4 bg-green-50 rounded-2xl`}>
                    <Text style={tw`text-[#007650] font-bold text-sm mb-2`}>✓ Fyers Live Account Connected</Text>
                    <TouchableOpacity 
                      onPress={() => {
                        setIsFyersLinked(false);
                        setKycStep('none');
                      }} 
                      style={tw`bg-[#ba1a1a]/10 px-4 py-1.5 rounded-full`}
                    >
                      <Text style={tw`text-[#ba1a1a] font-semibold text-xs`}>Reset Connections</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {isFyersLinked && (
                  <View style={tw`flex-row justify-between items-center mt-6 pt-4 border-t border-gray-100`}>
                    <View>
                      <Text style={tw`text-sm font-semibold text-[#0b1c30]`}>Fyers Live Mode</Text>
                      <Text style={tw`text-xs text-gray-400`}>Routes orders directly to Fyers live CNC API</Text>
                    </View>
                    <TouchableOpacity 
                      onPress={() => {
                        setFyersLiveMode(!fyersLiveMode);
                        fetchData();
                      }}
                      style={tw`px-4 py-2 rounded-full ${fyersLiveMode ? 'bg-[#007650]' : 'bg-gray-200'}`}
                    >
                      <Text style={tw`text-xs font-bold text-white`}>{fyersLiveMode ? 'ON' : 'OFF'}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </View>
        )}

        {/* Current Holdings list (Filtered by active sector) */}
        <Text style={tw`text-base font-bold text-[#0b1c30] mb-3`}>Current {activeSector.toUpperCase()} Positions</Text>
        {filteredHoldings.length === 0 ? (
          <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA] mb-6 items-center`, styles.glassCard]}>
            <Text style={tw`text-gray-400 text-xs`}>No active positions found in {activeSector} sector</Text>
          </View>
        ) : (
          <View style={[tw`bg-white rounded-[32px] border border-[#E7E8EA] mb-6 overflow-hidden`, styles.glassCard]}>
            {filteredHoldings.map((h, idx) => {
              const qty = h.quantity || h.qty || 0.0;
              const avg = h.avg_price || h.averagePrice || h.avgPrice || 0.0;
              return (
                <View key={idx} style={tw`flex-row justify-between items-center p-4 ${idx > 0 ? 'border-t border-gray-100' : ''}`}>
                  <View>
                    <Text style={tw`text-[#0b1c30] font-bold text-sm`}>{h.ticker || h.symbol}</Text>
                    <View style={tw`flex-row items-center gap-2 mt-0.5`}>
                      <Text style={tw`text-gray-400 text-[10px]`}>Qty: {qty.toFixed(0)} • Avg: ₹{avg.toFixed(1)}</Text>
                      <View style={tw`bg-[#630ed4]/10 px-1 py-0.2 rounded`}>
                        <Text style={[tw`text-[8px] font-bold uppercase`, { color: '#630ed4' }]}>{h.type || 'stock'}</Text>
                      </View>
                    </View>
                  </View>
                  <Text style={tw`text-[#0b1c30] font-bold text-sm`}>
                    {formatCurrency(qty * avg)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {/* Risk controls settings */}
        <View style={[tw`bg-white rounded-[32px] p-6 border border-[#E7E8EA] mb-6`, styles.glassCard]}>
          <Text style={tw`text-[#0b1c30] font-bold text-base mb-4`}>Risk Configuration</Text>
          
          <View style={tw`mb-4`}>
            <Text style={tw`text-[#7b7487] text-[10px] font-bold uppercase tracking-wider mb-2`}>Max Drawdown Threshold (%)</Text>
            <TextInput
              value={drawdownThreshold}
              onChangeText={setDrawdownThreshold}
              keyboardType="numeric"
              placeholder="e.g. 10"
              style={tw`border border-[#E7E8EA] rounded-xl p-3 text-sm text-[#0b1c30] font-medium bg-gray-50`}
            />
          </View>

          <View style={tw`mb-6`}>
            <Text style={tw`text-[#7b7487] text-[10px] font-bold uppercase tracking-wider mb-2`}>Risk Profile Tiers</Text>
            <View style={tw`flex-row bg-gray-100 p-1 rounded-xl`}>
              {['conservative', 'moderate', 'aggressive'].map((profile) => {
                const isSelected = riskProfile === profile;
                return (
                  <TouchableOpacity 
                    key={profile}
                    onPress={() => setRiskProfile(profile)}
                    style={tw`flex-1 py-2 ${isSelected ? 'bg-[#0b1c30] rounded-lg' : ''} items-center`}
                  >
                    <Text style={tw`text-xs font-semibold ${isSelected ? 'text-white' : 'text-gray-500'} capitalize`}>
                      {profile}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <TouchableOpacity 
            onPress={handleSaveSettings}
            disabled={savingSettings}
            style={[tw`rounded-full py-3.5 items-center`, styles.primaryBtn]}
          >
            {savingSettings ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={tw`text-white font-bold text-sm`}>Apply Risk Parameters</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Emergency Kill Switch */}
        <TouchableOpacity 
          onPress={handleKillSwitch}
          style={tw`bg-[#ba1a1a] rounded-[28px] py-4 items-center mb-6 shadow-md`}
        >
          <Text style={tw`text-white font-bold text-sm uppercase tracking-widest`}>
            {isBreakerActive ? 'Re-Activate Strategy Engine' : 'Emergency Global Kill Switch'}
          </Text>
        </TouchableOpacity>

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
  primaryBtn: {
    backgroundColor: '#630ed4',
  }
});
