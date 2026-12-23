import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { BASE_URL } from '../endpoint';
const TOKEN_KEY = 'ZTRADE_TOKEN';

export async function storeToken(token) {
  try {
    await AsyncStorage.setItem(TOKEN_KEY, token);
    return true;
  } catch (e) {
    console.warn('Failed to store token', e);
    return false;
  }
}

export async function getToken() {
  try {
    const t = await AsyncStorage.getItem(TOKEN_KEY);
    return t || null;
  } catch (e) {
    return null;
  }
}

export async function clearToken() {
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

export async function login(email, password) {
  const form = new URLSearchParams();
  form.append('username', email);
  form.append('password', password);

  const res = await fetch(`${BASE_URL}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString()
  });

  if (!res.ok) {
    throw new Error('Invalid credentials');
  }

  const data = await res.json();
  if (data.access_token) {
    await storeToken(data.access_token);
    return data.access_token;
  }
  throw new Error('No token returned');
}

export async function register(name, email, password) {
  const payload = { name, email, password, risk_profile: 'moderate', drawdown_threshold: 0.1 };
  const res = await fetch(`${BASE_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || 'Registration failed');
  }

  const data = await res.json();
  if (data.access_token) {
    await storeToken(data.access_token);
    return data.access_token;
  }
  throw new Error('No token returned');
}

export async function authFetch(url, opts = {}) {
  const token = await getToken();
  const headers = opts.headers || {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(url, { ...opts, headers });
  return res;
}

export async function getCurrentUser() {
  const token = await getToken();
  if (!token) return null;
  const res = await authFetch(`${BASE_URL}/users/me`);
  if (!res.ok) return null;
  return await res.json();
}

export async function logout() {
  await clearToken();
  return true;
}
