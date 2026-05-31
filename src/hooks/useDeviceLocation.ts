// Subscribes to the device's GPS position and magnetic compass heading.
// Returns live values plus permission / error state.

import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { LatLng } from '../lib/geo';

export type DeviceLocationState = {
  position: LatLng | null;
  /** Heading in degrees clockwise from TRUE north (0–360), or null if unknown. */
  heading: number | null;
  permissionDenied: boolean;
  error: string | null;
};

export function useDeviceLocation(): DeviceLocationState {
  const [state, setState] = useState<DeviceLocationState>({
    position: null,
    heading: null,
    permissionDenied: false,
    error: null,
  });

  // Keep subscription handles so we can clean them up on unmount.
  const subs = useRef<Location.LocationSubscription[]>([]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) setState((s) => ({ ...s, permissionDenied: true }));
          return;
        }

        const posSub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 5, // meters between updates
            timeInterval: 2000,
          },
          (loc) => {
            if (cancelled) return;
            setState((s) => ({
              ...s,
              position: { lat: loc.coords.latitude, lon: loc.coords.longitude },
            }));
          }
        );

        const headSub = await Location.watchHeadingAsync((h) => {
          if (cancelled) return;
          // trueHeading is -1 when the device can't determine true north;
          // fall back to magnetic heading in that case.
          const deg = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
          setState((s) => ({ ...s, heading: deg }));
        });

        subs.current = [posSub, headSub];
      } catch (err) {
        if (!cancelled) {
          setState((s) => ({ ...s, error: String(err) }));
        }
      }
    })();

    return () => {
      cancelled = true;
      subs.current.forEach((sub) => sub.remove());
      subs.current = [];
    };
  }, []);

  return state;
}
