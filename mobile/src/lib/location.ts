import * as Location from 'expo-location';

/** Thrown when we can't obtain a usable position (permission denied or failure). */
export class LocationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LocationError';
  }
}

/**
 * Request foreground permission and return the current coordinates. Used by
 * clock-in/out, which the server geofences — so we ask for high accuracy.
 */
export async function getCurrentCoords(): Promise<{ lat: number; lng: number }> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new LocationError('Location permission is needed to clock in. Enable it in Settings, then try again.');
  }
  try {
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    throw new LocationError('Couldn’t get your location. Make sure GPS is on and try again.');
  }
}
