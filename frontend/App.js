import React, { useState } from 'react';
import { View, Platform, SafeAreaView, StatusBar, Text, Modal, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Circle, Rect } from 'react-native-svg';

import MarketsScreen from './src/components/MarketsScreen';
import RecommendationsScreen from './src/components/RecommendationsScreen';
import DetailScreen from './src/components/DetailScreen';
import PortfolioScreen from './src/components/PortfolioScreen';
import NavigationDock from './src/components/NavigationDock';

export default function App() {
  // Onboarding Sequence States (Stitch Module 1 Alignment)
  const [onboardingStep, setOnboardingStep] = useState('otp'); // 'otp' | 'risk_profile' | 'dashboard'
  const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);
  const [selectedTiers, setSelectedTiers] = useState(['Casual Spot']);

  // Trading Dashboard States
  const [activeSector, setActiveSector] = useState('indian'); // 'indian' | 'us' | 'crypto' | 'commodities'
  const [activeSection, setActiveSection] = useState('explore'); // 'explore' | 'signals' | 'watchlist' | 'positions'
  const [showAiModal, setShowAiModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  
  // Ticker State
  const [selectedTicker, setSelectedTicker] = useState('RELIANCE');
  const [searchQuery, setSearchQuery] = useState('');

  const handleSectorChange = (sector) => {
    setActiveSector(sector);
    if (sector === 'indian') setSelectedTicker('RELIANCE');
    else if (sector === 'us') setSelectedTicker('AAPL');
    else if (sector === 'crypto') setSelectedTicker('BTCUSDT');
    else if (sector === 'commodities') setSelectedTicker('GC=F');
  };

  const handleTickerSelect = (ticker) => {
    setSelectedTicker(ticker);
    setActiveSection('watchlist');
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim()) {
      const cleanTicker = searchQuery.trim().toUpperCase();
      setSelectedTicker(cleanTicker);
      
      if (cleanTicker.endsWith('USDT') || ['BTC', 'ETH', 'SOL'].includes(cleanTicker)) {
        setActiveSector('crypto');
      } else if (cleanTicker.endsWith('=F') || ['GC', 'CL', 'SI'].includes(cleanTicker)) {
        setActiveSector('commodities');
      } else if (['AAPL', 'TSLA', 'NVDA', 'MSFT', 'AMZN'].includes(cleanTicker)) {
        setActiveSector('us');
      } else {
        setActiveSector('indian');
      }

      setSearchQuery('');
      setShowSearchModal(false);
      setActiveSection('watchlist');
    }
  };

  const handleOtpChange = (text, idx) => {
    const updated = [...otpValues];
    updated[idx] = text.slice(0, 1);
    setOtpValues(updated);
  };

  const toggleTier = (tier) => {
    if (selectedTiers.includes(tier)) {
      setSelectedTiers(selectedTiers.filter(t => t !== tier));
    } else {
      setSelectedTiers([...selectedTiers, tier]);
    }
  };

  // Render Dashboard
  const renderDashboardScreen = () => {
    switch (activeSection) {
      case 'explore':
        return (
          <MarketsScreen 
            activeSector={activeSector} 
            onTickerSelect={handleTickerSelect} 
            onSearchPress={() => setShowSearchModal(true)} 
          />
        );
      case 'signals':
        return (
          <RecommendationsScreen 
            activeSector={activeSector} 
            selectedTicker={selectedTicker} 
            setSelectedTicker={setSelectedTicker} 
          />
        );
      case 'watchlist':
        return (
          <DetailScreen 
            activeSector={activeSector} 
            selectedTicker={selectedTicker} 
            setSelectedTicker={setSelectedTicker} 
            onSearchPress={() => setShowSearchModal(true)} 
          />
        );
      case 'positions':
        return (
          <PortfolioScreen 
            activeSector={activeSector} 
          />
        );
      default:
        return (
          <MarketsScreen 
            activeSector={activeSector} 
            onTickerSelect={handleTickerSelect} 
            onSearchPress={() => setShowSearchModal(true)} 
          />
        );
    }
  };

  // 1. OTP Secure Access View (Stitch Page 618ca6)
  if (onboardingStep === 'otp') {
    return (
      <SafeAreaView style={tw`flex-1 bg-[#FDFBF7] justify-center px-6 relative`}>
        {/* Subtle upper right aura gradient */}
        <Svg height="300" width="300" style={styles.auraGrad}>
          <Defs>
            <LinearGradient id="aura" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor="#c084fc" stopOpacity="0.3" />
              <Stop offset="100%" stopColor="#f472b6" stopOpacity="0.0" />
            </LinearGradient>
          </Defs>
          <Circle cx="150" cy="150" r="150" fill="url(#aura)" />
        </Svg>

        <View style={tw`mb-10`}>
          <Text style={[tw`text-[11px] font-bold uppercase tracking-widest mb-2`, { color: '#630ed4' }]}>Secure Authentication</Text>
          <Text style={tw`text-[#0b1c30] text-3xl font-extrabold tracking-tight`}>GenZtrade Access</Text>
          <Text style={tw`text-gray-400 text-xs mt-2`}>Enter the 6-digit OTP verification code sent to your registered terminal device.</Text>
        </View>

        {/* OTP Input Grid */}
        <View style={tw`flex-row justify-between mb-8`}>
          {otpValues.map((val, idx) => (
            <TextInput
              key={idx}
              value={val}
              onChangeText={(text) => handleOtpChange(text, idx)}
              keyboardType="numeric"
              maxLength={1}
              textAlign="center"
              style={[
                tw`w-12 h-12 bg-white/70 border border-[#E7E8EA] rounded-2xl font-bold text-lg text-[#0b1c30]`,
                styles.glassBox
              ]}
            />
          ))}
        </View>

        <TouchableOpacity
          onPress={() => setOnboardingStep('risk_profile')}
          style={[tw`rounded-full py-4 items-center`, styles.primaryBtn]}
        >
          <Text style={tw`text-white font-extrabold text-sm tracking-wider`}>Enter Workspace</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // 2. Risk Profile & Market Activation View (Stitch Page d937ee)
  if (onboardingStep === 'risk_profile') {
    return (
      <SafeAreaView style={tw`flex-1 bg-[#FDFBF7] justify-center px-6 relative`}>
        <View style={tw`mb-8`}>
          <Text style={[tw`text-[11px] font-bold uppercase tracking-widest mb-2`, { color: '#630ed4' }]}>Workspace Config</Text>
          <Text style={tw`text-[#0b1c30] text-3xl font-extrabold tracking-tight`}>Market Activation Hub</Text>
          <Text style={tw`text-gray-400 text-xs mt-2`}>Select the operational modes you wish to initialize in your workspace.</Text>
        </View>

        {/* Multi-selectable blocks */}
        <View style={tw`flex flex-col gap-4 mb-10`}>
          {[
            { id: 'Casual Spot', desc: 'Liquid paper-trading without derivatives leverage.', icon: '📈' },
            { id: 'Algo-Driven Derivatives', desc: 'RSI, Bollinger Crossovers & automated orders.', icon: '🤖' },
            { id: 'Cross-Asset Arbitrage', desc: 'Sync equities with Commodities and Crypto streams.', icon: '🔄' }
          ].map((tier) => {
            const isSelected = selectedTiers.includes(tier.id);
            return (
              <TouchableOpacity
                key={tier.id}
                onPress={() => toggleTier(tier.id)}
                style={[
                  tw`p-5 rounded-[28px] border bg-white flex-row items-center justify-between`,
                  isSelected ? { borderColor: '#630ed4' } : { borderColor: '#E7E8EA' },
                  styles.glassBox
                ]}
              >
                <View style={tw`flex-row items-center gap-4 flex-1`}>
                  <Text style={tw`text-2xl`}>{tier.icon}</Text>
                  <View style={tw`flex-1`}>
                    <Text style={tw`text-[#0b1c30] font-bold text-sm`}>{tier.id}</Text>
                    <Text style={tw`text-gray-400 text-[10px] mt-0.5`}>{tier.desc}</Text>
                  </View>
                </View>
                <View style={tw`w-5 h-5 rounded-full border border-[#E7E8EA] justify-center items-center ${isSelected ? 'bg-[#630ed4]' : 'bg-transparent'}`}>
                  {isSelected && <Text style={tw`text-white text-[8px] font-bold`}>✓</Text>}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={() => setOnboardingStep('dashboard')}
          style={[tw`rounded-full py-4 items-center`, styles.primaryBtn]}
        >
          <Text style={tw`text-white font-extrabold text-sm tracking-wider`}>Activate Workspace</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // 3. Main Dashboard View
  return (
    <SafeAreaView style={tw`flex-1 bg-[#F8F9FF]`}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8F9FF" />

      {/* Level 2 Sub-Tabs Section Navigator */}
      <View style={tw`bg-white pt-3 px-4 flex-row justify-around border-b border-gray-100`}>
        {['explore', 'signals', 'watchlist', 'positions'].map((section) => {
          const isActive = activeSection === section;
          return (
            <TouchableOpacity
              key={section}
              onPress={() => setActiveSection(section)}
              style={tw`pb-3 px-2 ${isActive ? 'border-b-2 border-[#630ed4]' : ''}`}
            >
              <Text style={tw`text-[11px] font-extrabold capitalize tracking-wider ${isActive ? 'text-[#630ed4]' : 'text-gray-400'}`}>
                {section === 'explore' ? 'Market Home' : section === 'signals' ? 'Z-AI Signals' : section === 'watchlist' ? 'Technical Chart' : 'Positions'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      
      {/* Main View Area */}
      <View style={tw`flex-1`}>
        {renderDashboardScreen()}
      </View>

      {/* Level 1 Bottom Sector Navigator Dock */}
      <NavigationDock 
        activeSector={activeSector} 
        setActiveSector={handleSectorChange} 
        onCommandPress={() => setShowAiModal(!showAiModal)} 
      />

      {/* Z-Brain AI quick assessment overlay */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={showAiModal}
        onRequestClose={() => setShowAiModal(false)}
      >
        <TouchableOpacity 
          style={tw`flex-1 bg-black/40 justify-end`}
          activeOpacity={1}
          onPress={() => setShowAiModal(false)}
        >
          <View style={tw`bg-white rounded-t-[32px] p-6 pb-12`}>
            <Text style={tw`text-xl font-extrabold text-center mb-6 text-[#0b1c30]`}>Z-Brain AI Command Center</Text>
            
            <TouchableOpacity 
              onPress={() => {
                setShowAiModal(false);
                setActiveSection('signals');
              }}
              style={tw`bg-[#630ed4] p-4 rounded-2xl mb-3 flex-row items-center justify-center gap-2`}
            >
              <Text style={tw`text-white font-bold text-sm`}>⚡ Instant AI Strategy Analysis</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              onPress={() => {
                setShowAiModal(false);
                setActiveSection('positions');
              }}
              style={tw`bg-[#ba1a1a]/10 p-4 rounded-2xl flex-row items-center justify-center gap-2`}
            >
              <Text style={tw`text-[#ba1a1a] font-bold text-sm`}>⚠️ Trigger Global Kill Switch</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Global Search Modal overlay */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showSearchModal}
        onRequestClose={() => setShowSearchModal(false)}
      >
        <TouchableOpacity 
          style={tw`flex-1 bg-black/40 justify-start pt-20 px-6`}
          activeOpacity={1}
          onPress={() => setShowSearchModal(false)}
        >
          <View style={tw`bg-white rounded-[28px] p-5 shadow-2xl border border-gray-100`}>
            <Text style={tw`text-[#0b1c30] font-bold text-sm mb-3`}>Search Asset Classes</Text>
            <View style={tw`flex-row items-center bg-gray-100 rounded-xl px-3 py-1 mb-4`}>
              <TextInput
                placeholder="Search Stocks, Crypto, Commodities (e.g. BTCUSDT, AAPL)"
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearchSubmit}
                autoFocus
                autoCapitalize="characters"
                style={tw`flex-1 text-sm font-semibold text-[#0b1c30] py-2`}
              />
              {searchQuery.trim() ? (
                <TouchableOpacity onPress={handleSearchSubmit}>
                  <Text style={tw`text-[#630ed4] font-bold text-xs px-2`}>GO</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={tw`text-gray-400 text-[10px] font-bold uppercase tracking-wider mb-2`}>Popular Tickers</Text>
            <View style={tw`flex-row flex-wrap gap-2`}>
              {['RELIANCE', 'TCS', 'HDFCBANK', 'AAPL', 'TSLA', 'BTCUSDT', 'GC=F', 'CL=F'].map((t) => (
                <TouchableOpacity 
                  key={t}
                  onPress={() => {
                    setSelectedTicker(t);
                    
                    if (t.endsWith('USDT')) setActiveSector('crypto');
                    else if (t.endsWith('=F')) setActiveSector('commodities');
                    else if (['AAPL', 'TSLA'].includes(t)) setActiveSector('us');
                    else setActiveSector('indian');

                    setShowSearchModal(false);
                    setActiveSection('watchlist');
                  }}
                  style={tw`bg-gray-100 px-3 py-1.5 rounded-full`}
                >
                  <Text style={tw`text-xs font-bold text-[#7b7487]`}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  auraGrad: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  glassBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.02,
    shadowRadius: 10,
    elevation: 1,
  },
  primaryBtn: {
    backgroundColor: '#630ed4',
    shadowColor: '#630ed4',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 3,
  }
});
