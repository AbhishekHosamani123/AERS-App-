import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

/**
 * AERS Android app: shows the AERS web app and gives it a stable device ID,
 * so the one-device rule still works after a reinstall.
 */
/** In Expo Go, use the web app running on the same computer. Store builds always use the live site. */
const devHost = __DEV__ ? Constants.expoConfig?.hostUri?.split(':')[0] : undefined;
const APP_URL = (process.env.EXPO_PUBLIC_WEB_URL || (devHost ? `http://${devHost}:5273` : 'https://aers-app.vercel.app')).replace(/\/+$/, '');
const APP_HOST = new URL(APP_URL).host;
const TEXT = '#181818';

/** Only AERS pages open inside the app. Everything else goes to the phone's own apps. */
function isAers(url: string) {
  try {
    const u = new URL(url);
    return u.host === APP_HOST && (u.protocol === 'https:' || __DEV__);
  } catch {
    return false;
  }
}

function Shell() {
  const web = useRef<WebView<object>>(null);
  const insets = useSafeAreaInsets();
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const subs = [Keyboard.addListener('keyboardDidShow', () => setTyping(true)), Keyboard.addListener('keyboardDidHide', () => setTyping(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, [canGoBack]);

  // Runs before the page, and only on AERS pages.
  const device = useMemo(() => {
    const id = Platform.OS === 'android' ? Application.getAndroidId() : null;
    if (!id) return 'true;';
    const c = Platform.constants as { Brand?: string; Model?: string };
    const label = [c.Brand, c.Model].filter(Boolean).join(' ') || 'Android phone';
    return `if (location.host === ${JSON.stringify(APP_HOST)}) window.__AERS_DEVICE__ = ${JSON.stringify({ id: `android-${id}`, label })}; true;`;
  }, []);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.root}>
      <StatusBar style="dark" />
      <View style={{ height: insets.top, backgroundColor: styles.root.backgroundColor }} />
      {/* KeyboardAvoidingView sets its own bottom padding, so the space for the phone's gesture bar goes here. */}
      <View style={[styles.inner, { paddingBottom: typing ? 0 : insets.bottom }]}>
      {failed ? (
        <View style={styles.center}>
          <Text style={styles.title}>You are offline</Text>
          <Text style={styles.body}>Connect to the internet, then try again.</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => { setFailed(false); setLoading(true); }}>
            <Text style={styles.buttonText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <WebView<object>
          ref={web}
          source={{ uri: APP_URL }}
          style={styles.web}
          originWhitelist={['https://*', ...(__DEV__ ? ['http://*'] : []), 'mailto:*', 'tel:*']}
          injectedJavaScriptBeforeContentLoaded={device}
          domStorageEnabled
          allowFileAccess={false}
          mixedContentMode="never"
          setSupportMultipleWindows={false}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          webviewDebuggingEnabled={__DEV__}
          onNavigationStateChange={(n) => setCanGoBack(n.canGoBack)}
          onShouldStartLoadWithRequest={(r) => {
            if (isAers(r.url) || r.url === 'about:blank') return true;
            if (/^(https|mailto|tel):/.test(r.url)) Linking.openURL(r.url).catch(() => {});
            return false;
          }}
          onLoadEnd={() => setLoading(false)}
          onError={() => setFailed(true)}
          onRenderProcessGone={() => web.current?.reload()}
        />
      )}
      </View>
      {loading && !failed ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          <ActivityIndicator size="large" color="#0066f5" accessibilityLabel="Opening AERS" />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

export default function App() {
  return <SafeAreaProvider><Shell /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  inner: { flex: 1 },
  web: { flex: 1, backgroundColor: '#ffffff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: '#ffffff' },
  title: { fontSize: 22, fontWeight: '700', color: TEXT },
  body: { fontSize: 16, color: '#51627a', textAlign: 'center' },
  button: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 28, borderRadius: 14, backgroundColor: '#0066f5' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
