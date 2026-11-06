import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
// @ts-ignore react-native-webview ships RN-only types; runtime works fine
import { WebView } from 'react-native-webview';

/**
 * AERS — self-contained Android app.
 *
 * The production Vite build (../dist) is copied into
 * android/app/src/main/assets/www/ at build time (see DISTRIBUTION.md) and
 * loaded here directly from device assets. No dev server or internet
 * connection is required: all screens, lesson content and lesson videos ship
 * inside the APK. Lessons whose video was not added yet fall back to the
 * built-in transcript mode inside the web app itself.
 *
 * Optional: set EXPO_PUBLIC_WEB_URL to debug against a running dev server or
 * hosted deployment instead of the bundled assets.
 */

const AERS_BLUE = '#0066F5';

const BUNDLED_URL = 'file:///android_asset/www/index.html';

/**
 * Production APKs ALWAYS load the bundled offline app. The env override is
 * honoured only in development (Metro/Expo Go), so a release build can never
 * point the WebView at a LAN dev server (e.g. http://10.x.x.x:5173), which
 * Android blocks for cleartext HTTP.
 */
const webUrl = __DEV__ && process.env.EXPO_PUBLIC_WEB_URL?.trim()
  ? process.env.EXPO_PUBLIC_WEB_URL.trim()
  : BUNDLED_URL;
const isBundled = webUrl === BUNDLED_URL;

export default function App() {
  const webViewRef = useRef<WebView>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);

  // Load timeout: if WebView hasn't finished in 30s (cold start with ~200MB
  // bundled assets can be slow on low-end Android), show the help overlay.
  useEffect(() => {
    if (!loading) {
      setLoadTimedOut(false);
      return;
    }
    const t = setTimeout(() => setLoadTimedOut(true), 30000);
    return () => clearTimeout(t);
  }, [loading]);

  const handleNavStateChange = useCallback((nav: { canGoBack?: boolean }) => {
    setCanGoBack(!!nav.canGoBack);
  }, []);

  // Android hardware back -> WebView history, then minimize
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  // External links (https outside the app) -> OS handler
  const handleShouldStartLoad = useCallback(
    (request: { url: string }) => {
      const url = request.url;
      if (isBundled) {
        // Bundled mode: keep file:// navigation inside the WebView,
        // hand tel:/mailto:/https to the OS.
        if (url.startsWith('file://')) return true;
        if (url.startsWith('tel:') || url.startsWith('mailto:') || url.startsWith('https://')) {
          Linking.openURL(url).catch(() => {});
          return false;
        }
        return true;
      }
      return url.startsWith(webUrl) || url.startsWith('about:') || url.startsWith('data:');
    },
    [webUrl]
  );

  const reload = useCallback(() => {
    setWebError(null);
    setLoadTimedOut(false);
    setLoading(true);
    webViewRef.current?.reload();
  }, []);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      {/* AERS brand header — wordmark only; back appears only when there is history */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>AERS</Text>
        </View>
        {canGoBack ? (
          <TouchableOpacity
            onPress={() => webViewRef.current?.goBack()}
            hitSlop={12}
            style={styles.backBtn}
            accessibilityLabel="Go back"
          >
            <Text style={styles.backBtnText}>‹ Back</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.webWrap}>
        {/* @ts-ignore react-native-webview works at runtime, types incomplete */}
        <WebView
          ref={webViewRef}
          source={{ uri: webUrl }}
          style={styles.webview}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          allowFileAccess
          allowFileAccessFromFileURLs
          allowUniversalAccessFromFileURLs
          mixedContentMode="always"
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          startInLoadingState={false}
          onNavigationStateChange={handleNavStateChange}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          onLoadEnd={() => setLoading(false)}
          onLoadProgress={({ nativeEvent }: any) => {
            if (nativeEvent.progress >= 1) setLoading(false);
          }}
          onError={(e: any) => {
            const msg = e.nativeEvent.description || 'Failed to load the app.';
            setWebError(msg);
            setLoading(false);
          }}
          renderError={(name: any, code: any, desc: any) => (
            <CenterMessage
              title="Something went wrong"
              body={`${name} (${code}): ${desc}`}
              url={webUrl}
              onRetry={reload}
            />
          )}
        />

        {/* Centered splash while the app boots */}
        {loading && !webError ? (
          <View pointerEvents="none" style={styles.loadingOverlay}>
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color={AERS_BLUE} />
              <Text style={styles.loadingTitle}>Loading AERS…</Text>
            </View>
          </View>
        ) : null}

        {/* Error help — bundled assets should never hit this; shown only on real failure */}
        {(loadTimedOut || webError) && !loading ? (
          <View style={styles.helpOverlay}>
            <View style={styles.helpCard}>
              <Text style={styles.helpTitle}>
                {webError ? 'AERS could not start' : 'Still starting…'}
              </Text>
              <Text style={styles.helpBody}>
                {webError
                  ? webError
                  : 'The app is taking longer than usual to open. You can try again.'}
              </Text>
              <TouchableOpacity style={styles.primaryBtn} onPress={reload}>
                <Text style={styles.primaryBtnText}>Try Again</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function CenterMessage({
  title,
  body,
  url,
  onRetry,
}: {
  title: string;
  body: string;
  url: string;
  onRetry: () => void;
}) {
  return (
    <View style={styles.centerMsgWrap}>
      <Text style={styles.centerMsgTitle}>{title}</Text>
      <Text style={styles.centerMsgBody}>{body}</Text>
      {!url.startsWith('file://') ? (
        <Text style={styles.centerMsgUrl}>{url}</Text>
      ) : null}
      <TouchableOpacity style={styles.primaryBtn} onPress={onRetry}>
        <Text style={styles.primaryBtnText}>Try Again</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: AERS_BLUE,
  },
  header: {
    backgroundColor: AERS_BLUE,
    paddingTop: Platform.OS === 'android' ? 34 : 48,
    paddingBottom: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  backBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  backBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  webWrap: {
    flex: 1,
    backgroundColor: '#fff',
    overflow: 'hidden',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  webview: {
    flex: 1,
    backgroundColor: '#fff',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  loadingCard: {
    alignItems: 'center',
    gap: 10,
  },
  loadingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
  },
  helpOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  helpCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    gap: 10,
  },
  helpTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0f172a',
  },
  helpBody: {
    fontSize: 13,
    lineHeight: 18,
    color: '#334155',
  },
  primaryBtn: {
    backgroundColor: AERS_BLUE,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 14,
  },
  centerMsgWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  centerMsgTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  centerMsgBody: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
  },
  centerMsgUrl: {
    fontSize: 11,
    color: '#64748b',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
});
