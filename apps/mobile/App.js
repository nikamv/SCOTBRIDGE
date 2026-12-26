import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';

// Public, non-secret API base URL. On a physical device set it to the computer's LAN IP
// (app.json -> expo.extra.apiBaseUrl), e.g. http://192.168.1.10:5000
const API = Constants.expoConfig?.extra?.apiBaseUrl ?? 'http://localhost:5000';

export default function App() {
  const [status, setStatus] = useState('checking...');
  useEffect(() => {
    fetch(`${API}/api/v1/health`)
      .then((r) => r.json())
      .then((b) => setStatus(b.status))
      .catch(() => setStatus('unreachable'));
  }, []);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>SCOTBRIDGE Mobile</Text>
      <Text>Backend ({API}): {status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: 'bold', marginBottom: 8 },
});
