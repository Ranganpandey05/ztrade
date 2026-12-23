import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import tw from 'twrnc';
import { Compass, Globe, Coins, Package } from 'lucide-react-native';
import Svg, { Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import theme from '../theme';

export default function NavigationDock({ activeSector, setActiveSector, onCommandPress }) {

  const renderIcon = (sectorId, isActive) => {
    // Active states use the Stitch primary color (#630ed4), inactive states use outline color (#7b7487)
    const color = isActive ? theme.primary : theme.outline;
    const size = 22;

    switch (sectorId) {
      case 'indian':
        return <Compass size={size} color={color} />;
      case 'us':
        return <Globe size={size} color={color} />;
      case 'crypto':
        return <Coins size={size} color={color} />;
      case 'commodities':
        return <Package size={size} color={color} />;
      default:
        return null;
    }
  };

  return (
    <View style={[
      tw`absolute bottom-6 left-4 right-4 flex-row justify-between items-center px-4 py-3 border z-40`,
      styles.glassDock
    ]}>

      {/* Left Sectors */}
      <View style={tw`flex-row flex-1 justify-around items-center`}>
        {['indian', 'us'].map((sectorId) => {
          const isActive = activeSector === sectorId;
          return (
            <TouchableOpacity
              key={sectorId}
              onPress={() => setActiveSector(sectorId)}
              style={tw`p-2 items-center`}
            >
              {renderIcon(sectorId, isActive)}
              <Text style={[tw`text-[9px] font-bold mt-0.5`, { color: isActive ? theme.primary : theme.outline }]}>
                {sectorId === 'indian' ? 'Indian' : 'US Stocks'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Central Command Center Z button */}
      <TouchableOpacity
        onPress={onCommandPress}
        style={styles.zButtonContainer}
      >
          <Svg height="56" width="56" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="zGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={theme.secondary} />
              <Stop offset="100%" stopColor={theme.primary} />
            </LinearGradient>
          </Defs>
          <Circle cx="28" cy="28" r="28" fill="url(#zGrad)" />
        </Svg>
        <Text style={tw`text-white font-extrabold text-2xl tracking-tighter`}>Z</Text>
      </TouchableOpacity>

      {/* Right Sectors */}
      <View style={tw`flex-row flex-1 justify-around items-center`}>
        {['crypto', 'commodities'].map((sectorId) => {
          const isActive = activeSector === sectorId;
          return (
            <TouchableOpacity
              key={sectorId}
              onPress={() => setActiveSector(sectorId)}
              style={tw`p-2 items-center`}
            >
              {renderIcon(sectorId, isActive)}
              <Text style={[tw`text-[9px] font-bold mt-0.5`, { color: isActive ? theme.primary : theme.outline }]}>
                {sectorId === 'crypto' ? 'Crypto' : 'Commodity'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  glassDock: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    backdropFilter: 'blur(20px)',
    borderRadius: 9999,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 5,
  },
  zButtonContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: -20,
    shadowColor: '#a400b7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  }
});
