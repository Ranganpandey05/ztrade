import {Platform} from 'react-native';
// Use one loopback origin for the app, the API and the embedded paper console.
const web = Platform.OS === 'web';
export const BASE_URL = web && !['8081','19006'].includes(window.location.port)
  ? window.location.origin
  : 'http://127.0.0.1:8000';
