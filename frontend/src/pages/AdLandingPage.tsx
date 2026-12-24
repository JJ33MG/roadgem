import { Navigate, useLocation, useParams } from 'react-router-dom';
import { adLandingTarget } from '@/lib/adTrip';

/**
 * /go/<slug> (24 Dec): the short landing of an ad or a bio link. Opens the ad's ready trip at once with ?from_ad and
 * every utm parameter kept (the visit's source was already read from this address when the app started); an unknown
 * slug goes to the planner, with the same parameters.
 */
export function AdLandingPage() {
  const { slug } = useParams<{ slug: string }>();
  const { search } = useLocation();
  return <Navigate replace to={adLandingTarget(slug, search) ?? `/plan${search}`} />;
}
