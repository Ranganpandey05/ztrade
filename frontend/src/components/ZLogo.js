import React from 'react';
import { Image, View } from 'react-native';
import theme from '../theme';

export default function ZLogo({ size = 36 }) {
  const src = require('../../assets/icon.png');
  return (
    <View style={{ width: size, height: size, borderRadius: size/2, overflow: 'hidden', backgroundColor: theme.surface }}>
      <Image source={src} style={{ width: size, height: size, resizeMode: 'cover' }} />
    </View>
  );
}
