import StrategyLab from './src/components/StrategyLab';
import React, { useState, useEffect } from 'react';
import { View, Platform, SafeAreaView, StatusBar, Text, Modal, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import tw from 'twrnc';
import Svg, { Defs, LinearGradient, Stop, Circle, Rect } from 'react-native-svg';

import MarketsScreen from './src/components/MarketsScreen';
import RecommendationsScreen from './src/components/RecommendationsScreen';
import DetailScreen from './src/components/DetailScreen';
import PortfolioScreen from './src/components/PortfolioScreen';
import NavigationDock from './src/components/NavigationDock';
import { authFetch } from './src/services/auth';
import theme from './src/theme';

import { BASE_URL } from './src/endpoint';
import LoginModal from './src/components/LoginModal';
import ZLogo from './src/components/ZLogo';
import { createWebSocket } from './src/services/ws';
import { Alert } from 'react-native';
import { getCurrentUser } from './src/services/auth';

export default function App() {
  // Onboarding Sequence States (Stitch Module 1 Alignment)
  const [positionsVersion,setPositionsVersion]=useState(0);
  const [lab, setLab] = useState(true);
  // Trading Dashboard States
  const [activeSector, setActiveSector] = useState('indian'); // 'indian' | 'us' | 'crypto' | 'commodities'
  const [activeSection, setActiveSection] = useState('explore'); // 'explore' | 'signals' | 'watchlist' | 'positions'
  const [showAiModal, setShowAiModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Ticker State
  const [selectedTicker, setSelectedTicker] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [popularTickers, setPopularTickers] = useState([]);

  const handleSectorChange = (sector) => {
    setActiveSector(sector);
    // Clear selection and let child components fetch default tickers for this sector
    setSelectedTicker('');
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
      } else if (['AAPL', 'TSLA', 'NVDA', 'MSFT', 'AMZN', 'SPY'].includes(cleanTicker)) {
        setActiveSector('us');
      } else {
        setActiveSector('indian');
      }

      setSearchQuery('');
      setShowSearchModal(false);
      setActiveSection('watchlist');
    }
  };

  const renderDashboardScreen = () => {
    if (!currentUser && ['positions','signals'].includes(activeSection)) {
      return <View style={tw`p-8`}>
        <Text style={tw`text-xl font-bold mb-3`}>Your paper account</Text>
        <Text>Sign in with a local test account to use signals and positions. The strategy lab works without an account.</Text>
        <TouchableOpacity style={tw`mt-4 p-4 bg-[#630ed4] rounded-xl`} onPress={()=>setShowAuthModal(true)}><Text style={tw`text-white font-bold`}>Sign in or register</Text></TouchableOpacity>
      </View>;
    }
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
          <PortfolioScreen key={positionsVersion}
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

  useEffect(() => {
    if(lab)return;
    const ws = createWebSocket(
      (data) => {
        // handle incoming signal broadcasts
        if (data && data.type === 'signal') {
          Alert.alert(`AI Signal: ${data.ticker}`, `${data.action} (${Math.round(data.confidence)}%)\n${data.reasoning}`);
        }
      },
      () => console.log('WS connected'),
      () => console.log('WS closed')
    );

    return () => {
      try { ws && ws.close(); } catch (e) {}
    };
  }, [lab]);

  useEffect(() => {
    // Fetch popular tickers for quick search buttons
    const fetchPopular = async () => {
      try {
        const res = await fetch(`${BASE_URL}/market/tickers?sector=indian`);
        if (res.ok) {
          const list = await res.json();
          setPopularTickers((list || []).slice(0, 8).map(i => i.ticker));
        }
      } catch (e) {
        setPopularTickers(['RELIANCE','TCS','HDFCBANK','AAPL','TSLA','BTCUSDT','GC=F','CL=F']);
      }
    };
    fetchPopular();
  }, []);

  // Load current user if logged in
  useEffect(() => {
    const loadCurrentUser = async () => {
      try {
        const u = await getCurrentUser();
        if (u) setCurrentUser(u);
      } catch (e) {
        // ignore
      }
    };
    loadCurrentUser();
  }, []);

  if (lab) return <StrategyLab onMarkets={() => setLab(false)} />;
  // 3. Main Dashboard View
  return (
    <SafeAreaView style={tw`flex-1 bg-[#F8F9FF]`}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8F9FF" />

      {/* Level 2 Sub-Tabs Section Navigator */}
      <View style={tw`bg-white pt-3 px-4 border-b border-gray-100`}>
        <View style={tw`flex-row items-center justify-between w-full mb-2`}>
          <View style={tw`flex-row items-center gap-3`}>
            <ZLogo size={36} />
            <Text style={tw`text-lg font-extrabold`}>ZTradeNeo</Text>
            <TouchableOpacity onPress={()=>setLab(true)}><Text style={tw`font-bold text-[#630ed4]`}>Strategy lab</Text></TouchableOpacity>
          </View>
          <View>
            {currentUser ? (
              <View style={tw`flex-row items-center gap-2`}>
                <Text style={tw`text-sm text-[#0b1c30] font-bold`}>{currentUser.name}</Text>
                <TouchableOpacity onPress={async () => { await import('./src/services/auth').then(m => m.logout()); setCurrentUser(null); }}>
                  <Text style={tw`text-xs text-[#ba1a1a] font-bold`}>Logout</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity onPress={() => setShowAuthModal(true)} style={tw`mr-2`}>
                <Text style={tw`text-xs text-[#630ed4] font-bold`}>Sign In</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
        <Text style={tw`mb-2 text-xs text-gray-600`}>Simulation · P = paper units · separate lab balance</Text>
        <View style={tw`flex-row flex-wrap justify-between`}>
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
      </View>

      {/* Main View Area */}
      <View style={tw`flex-1`}>
        <React.Fragment key={String(currentUser?.id ?? "guest") + activeSector}>{renderDashboardScreen()}</React.Fragment>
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
            <Text style={tw`text-xl font-extrabold text-center mb-6 text-[#0b1c30]`}>Paper controls</Text>

            <TouchableOpacity
              onPress={() => {
                setShowAiModal(false);
                setActiveSection('signals');
              }}
              style={tw`bg-[#630ed4] p-4 rounded-2xl mb-3 flex-row items-center justify-center gap-2`}
            >
              <Text style={tw`text-white font-bold text-sm`}>⚡ Review rule-based signals</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={async () => {
                setShowAiModal(false);
                if (!currentUser) {setShowAuthModal(true);return;}
                try {
                  // Toggle kill switch ON
                  const res = await authFetch(`${BASE_URL}/risk/kill-switch?active=true`, { method: 'POST' });
                  if (res.ok) {
                    setPositionsVersion(n=>n+1); setActiveSection('positions');
                  } else {
                    const err = await res.json();
                    console.warn('Kill switch request failed', err);
                    setActiveSection('positions');
                  }
                } catch (e) {
                  console.warn('Kill switch network error', e);
                  setActiveSection('positions');
                }
              }}
              style={tw`bg-[#ba1a1a]/10 p-4 rounded-2xl flex-row items-center justify-center gap-2`}
            >
              <Text style={tw`text-[#ba1a1a] font-bold text-sm`}>⚠️ Pause my paper account</Text>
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

      {/* Authentication Modal */}
      <LoginModal
        visible={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onLoginSuccess={async (token) => {
          setShowAuthModal(false);
          const u = await getCurrentUser();
          setCurrentUser(u);
        }}
      />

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
    backgroundColor: theme.primary,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 3,
  }
});
