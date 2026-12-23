import React, { useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import tw from 'twrnc';
import { login, register, getToken } from '../services/auth';
import theme from '../theme';

export default function LoginModal({ visible, onClose, onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setLoading(true);
    try {
      const token = await login(email, password);
      setPassword(""); onLoginSuccess && onLoginSuccess(token);
      onClose();
    } catch (e) {
      Alert.alert('Login failed', e.message || 'Check credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (password.length < 8 || !name.trim() || !email.includes('@')) return Alert.alert('Check details','Use a display name, test email and at least eight password characters.');
    setLoading(true);
    try {
      const token = await register(name, email, password);
      setPassword(""); onLoginSuccess && onLoginSuccess(token);
      onClose();
    } catch (e) {
      Alert.alert('Registration failed', e.message || 'Could not register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={tw`flex-1 bg-black/40 justify-center px-6`}>
        <View style={tw`bg-white rounded-2xl p-6`}>
          <Text style={tw`text-xl font-bold mb-2`}>Local paper account</Text><Text>Use fictional details and a unique test password (8+ characters).</Text>
          <TextInput value={email} onChangeText={setEmail} placeholder="Email" style={tw`border p-3 rounded mb-2`} autoCapitalize='none' />
          <TextInput value={password} onChangeText={setPassword} placeholder="Password" secureTextEntry style={tw`border p-3 rounded mb-2`} />
          <TextInput value={name} onChangeText={setName} placeholder="Display name (for registration)" style={tw`border p-3 rounded mb-4`} />

          <View style={tw`flex-row justify-between`}>
            <TouchableOpacity onPress={handleLogin} style={[tw`px-4 py-3 rounded`, { backgroundColor: theme.primary }]} disabled={loading}>
              <Text style={tw`text-white`}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleRegister} style={[tw`px-4 py-3 rounded`, { backgroundColor: '#10b981' }]} disabled={loading}>
              <Text style={tw`text-white`}>Register</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={onClose} style={tw`mt-4 items-center`}>
            <Text style={tw`text-sm text-gray-400`}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}
