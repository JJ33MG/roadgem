# Domestic trip vignette fix: before and after (17 Dec)

**Bug:** a trip that stays inside one country, planned with stop names without a country ("Ljubljana" -> "Piran"), showed no vignette for that country and used the default fuel price.

**Cause:** `backend/src/utils/routeGems.ts` took a leg's starting country only from the stop's name (`countryOfAddress`, needs "…, Slovenia"). With no country in any name and no "Entering <country>" step on the road, every kilometre was counted under the unknown country `XX`: no vignette, default fuel price.

**Fix:** when the name has no country, the stop's own coordinates give it (`countryAt`, from the country borders shipped with `@rapideditor/country-coder`; offline, no API call, nothing paid). A country in the name still wins, and border crossings still split a leg where Google says "Entering <country>".

## The trip used

3-day car trip, hotels, Ljubljana -> Piran, stops as the planner returns them (names without a country):

| Stop | Lat, lng | Leg to next stop |
|---|---|---|
| Ljubljana | 46.0569, 14.5058 | 55 km, 0.8 h |
| Bled | 46.3683, 14.1146 | 101 km, 1.2 h |
| Postojna | 45.7826, 14.2036 | 74 km, 1.0 h |
| Piran | 45.5283, 13.5683 | |

Computed by calling `routeLine` (Google's route replaced by these legs, no border crossing) and then `costsOfPlanner` / the trip total formula (`tripCostOf`: driving + 2 nights). No live site or API was used.

## Before and after

| | Before | After |
|---|---|---|
| Country per leg | `XX` (unknown) on all 3 legs | `SI` on all 3 legs |
| Vignettes | none | Slovenian 7-day vignette €16 |
| Fuel price used | default €1.75/l petrol | Slovenia €1.50/l petrol |
| Fuel, leg 1 / 2 / 3 | €6.26 / €11.49 / €8.42 | €5.36 / €9.85 / €7.22 |
| Fuel, total (230 km) | €26.17 | €22.43 |
| Tolls | €0 | €0 (Slovenia is vignette only) |
| Driving cost (fuel + tolls + vignettes) | €26.17 | €38.43 |
| Hotels (2 nights × €110) | €220 | €220 |
| **Trip total shown** | **€246** | **€258** |

The total goes up by €12: the €16 vignette that was missing, minus €3.74 because Slovenian fuel is cheaper than the default.

## Unchanged

- "Ljubljana, Slovenia" -> "Piran, Slovenia": same result as before (the name gives the country).
- Border crossings (e.g. Ljubljana -> Zagreb): the leg is still split where Google says "Entering Croatia".
