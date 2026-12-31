import { computeRoute } from './google';
import dotenv from 'dotenv';

dotenv.config();

interface RouteStop {
  location: string;
  latitude: number;
  longitude: number;
}

interface RouteResult {
  totalDistance: number;
  totalTime: number;
}

export async function calculateRoute(stops: RouteStop[]): Promise<RouteResult> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;

  // Not known is 0 (the page then shows no distance), never a guess.
  const route = apiKey && stops.length > 1
    ? await computeRoute(stops.map((s) => ({ lat: s.latitude, lng: s.longitude })), apiKey).catch(() => null)
    : null;
  if (!route) return { totalDistance: 0, totalTime: 0 };
  const totalDistanceMeters = route.legs.reduce((sum, leg) => sum + leg.meters, 0);
  const totalTimeSeconds = route.legs.reduce((sum, leg) => sum + leg.seconds, 0);

  return {
    totalDistance: Math.round((totalDistanceMeters / 1000) * 10) / 10,
    totalTime: Math.round((totalTimeSeconds / 3600) * 10) / 10,
  };
}
