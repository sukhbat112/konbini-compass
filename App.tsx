import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { useDeviceLocation } from './src/hooks/useDeviceLocation';
import {
  bearingDegrees,
  formatDistance,
  routeGuidanceBearing,
} from './src/lib/geo';
import {
  ALL_BRANDS,
  Konbini,
  KonbiniBrand,
  fetchNearbyKonbini,
} from './src/lib/konbini';
import { WalkingRoute, fetchWalkingRoute } from './src/lib/routing';

type Mode = 'direct' | 'road';
type BrandFilter = KonbiniBrand | 'All';

export default function App() {
  const { position, heading, permissionDenied, error } = useDeviceLocation();

  const [konbinis, setKonbinis] = useState<Konbini[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [brand, setBrand] = useState<BrandFilter>('All');
  const [mode, setMode] = useState<Mode>('direct');

  const [route, setRoute] = useState<WalkingRoute | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Fetch the konbini list once we first get a position, and on manual refresh.
  const hasFetched = useRef(false);
  const loadKonbini = useMemo(
    () => async (p: { lat: number; lon: number }) => {
      setLoadingList(true);
      setListError(null);
      try {
        setKonbinis(await fetchNearbyKonbini(p));
      } catch (e) {
        setListError('Could not load konbini. Check your connection.');
      } finally {
        setLoadingList(false);
      }
    },
    []
  );

  useEffect(() => {
    if (position && !hasFetched.current) {
      hasFetched.current = true;
      loadKonbini(position);
    }
  }, [position, loadKonbini]);

  // The nearest konbini matching the current brand filter.
  const target = useMemo<Konbini | null>(() => {
    const list =
      brand === 'All' ? konbinis : konbinis.filter((k) => k.brand === brand);
    return list[0] ?? null; // list is already sorted nearest-first
  }, [konbinis, brand]);

  // In road mode, fetch a walking route whenever the target changes.
  useEffect(() => {
    if (mode !== 'road' || !position || !target) {
      setRoute(null);
      return;
    }
    let cancelled = false;
    setLoadingRoute(true);
    fetchWalkingRoute(position, target.location)
      .then((r) => !cancelled && setRoute(r))
      .catch(() => !cancelled && setRoute(null))
      .finally(() => !cancelled && setLoadingRoute(false));
    return () => {
      cancelled = true;
    };
    // Re-route when the chosen store changes, not on every GPS tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, target?.id]);

  // The bearing the arrow should indicate (degrees from true north).
  const targetBearing = useMemo<number | null>(() => {
    if (!position || !target) return null;
    if (mode === 'direct') return bearingDegrees(position, target.location);
    if (route) return routeGuidanceBearing(position, route.polyline);
    return bearingDegrees(position, target.location); // fall back while routing
  }, [position, target, mode, route]);

  // Arrow rotation relative to the phone: subtract the device heading so the
  // arrow points at the real-world direction regardless of how you hold it.
  const arrowRotation =
    targetBearing != null && heading != null
      ? (targetBearing - heading + 360) % 360
      : null;

  // ---- Render ----------------------------------------------------------

  if (permissionDenied) {
    return (
      <Centered>
        <Text style={styles.title}>Location needed</Text>
        <Text style={styles.muted}>
          Konbini Compass needs your location to point you to the nearest store.
          Enable location access in Settings and reopen the app.
        </Text>
      </Centered>
    );
  }

  if (!position) {
    return (
      <Centered>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.muted}>Getting your location…</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </Centered>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Text style={styles.title}>コンビニ Compass</Text>

      {/* Mode toggle: point straight vs follow the road */}
      <View style={styles.toggleRow}>
        <ToggleButton
          label="➤ Direct"
          active={mode === 'direct'}
          onPress={() => setMode('direct')}
        />
        <ToggleButton
          label="🛣 Road"
          active={mode === 'road'}
          onPress={() => setMode('road')}
        />
      </View>

      {/* The compass */}
      <View style={styles.compass}>
        <View style={styles.compassRing}>
          {arrowRotation != null ? (
            <Text
              style={[
                styles.arrow,
                { transform: [{ rotate: `${arrowRotation}deg` }] },
              ]}
            >
              ↑
            </Text>
          ) : (
            <Text style={styles.muted}>
              {heading == null ? 'Calibrating compass…' : 'No konbini found'}
            </Text>
          )}
        </View>
      </View>

      {/* Target info */}
      <View style={styles.info}>
        {loadingList ? (
          <ActivityIndicator color="#fff" />
        ) : target ? (
          <>
            <Text style={styles.distance}>
              {formatDistance(
                mode === 'road' && route ? route.distanceM : target.distanceM
              )}
            </Text>
            <Text style={styles.name}>{target.name}</Text>
            <Text style={styles.muted}>
              {mode === 'road'
                ? loadingRoute
                  ? 'finding walking route…'
                  : route
                  ? 'walking distance along roads'
                  : 'no route — showing straight line'
                : 'straight-line distance'}
            </Text>
          </>
        ) : (
          <Text style={styles.muted}>
            {listError ?? 'No matching konbini nearby'}
          </Text>
        )}
      </View>

      {/* Brand filter */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {(['All', ...ALL_BRANDS] as BrandFilter[]).map((b) => (
          <Pressable
            key={b}
            onPress={() => setBrand(b)}
            style={[styles.chip, brand === b && styles.chipActive]}
          >
            <Text style={[styles.chipText, brand === b && styles.chipTextActive]}>
              {b}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <Pressable
        style={styles.refresh}
        onPress={() => position && loadKonbini(position)}
      >
        <Text style={styles.refreshText}>↻ Refresh stores</Text>
      </Pressable>
    </View>
  );
}

// ---- Small presentational helpers --------------------------------------

function Centered({ children }: { children: React.ReactNode }) {
  return <View style={[styles.container, styles.center]}>{children}</View>;
}

function ToggleButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.toggle, active && styles.toggleActive]}
    >
      <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const ACCENT = '#3ddc84';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d1117',
    paddingTop: 64,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  center: { justifyContent: 'center' },
  title: { color: '#fff', fontSize: 24, fontWeight: '700', marginBottom: 16 },
  toggleRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  toggle: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
  },
  toggleActive: { backgroundColor: ACCENT, borderColor: ACCENT },
  toggleText: { color: '#8b949e', fontWeight: '600' },
  toggleTextActive: { color: '#0d1117' },
  compass: { marginVertical: 16 },
  compassRing: {
    width: 240,
    height: 240,
    borderRadius: 120,
    borderWidth: 3,
    borderColor: '#30363d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: { fontSize: 140, color: ACCENT, lineHeight: 150 },
  info: { alignItems: 'center', marginTop: 24, minHeight: 90 },
  distance: { color: '#fff', fontSize: 44, fontWeight: '800' },
  name: { color: '#fff', fontSize: 18, marginTop: 4 },
  muted: { color: '#8b949e', marginTop: 8, textAlign: 'center', lineHeight: 20 },
  error: { color: '#f85149', marginTop: 12, textAlign: 'center' },
  filterRow: { gap: 8, paddingVertical: 16, paddingHorizontal: 4 },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: '#161b22',
    borderWidth: 1,
    borderColor: '#30363d',
  },
  chipActive: { backgroundColor: '#1f6feb', borderColor: '#1f6feb' },
  chipText: { color: '#8b949e', fontSize: 13 },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  refresh: { marginTop: 8, padding: 12 },
  refreshText: { color: ACCENT, fontWeight: '600' },
});
