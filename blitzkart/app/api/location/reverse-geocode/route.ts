import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const coordinatesSchema = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

type GoogleAddressComponent = { long_name?: string; short_name?: string; types?: string[] };
type GoogleGeocodeResult = { address_components?: GoogleAddressComponent[]; formatted_address?: string; types?: string[] };

function component(components: GoogleAddressComponent[], ...types: string[]) {
  return components.find((entry) => types.some((type) => entry.types?.includes(type)))?.long_name?.trim() ?? "";
}

export async function POST(request: Request) {
  let coordinates: z.infer<typeof coordinatesSchema>;
  try {
    coordinates = coordinatesSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "Location coordinates are invalid. Enter your PIN code manually." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  const apiKey = process.env.GOOGLE_GEOCODING_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Automatic address lookup is not configured yet. Please enter your PIN code manually." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const params = new URLSearchParams({
      latlng: `${coordinates.latitude},${coordinates.longitude}`,
      key: apiKey,
      language: "en",
      region: "in",
    });
    const response = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Geocoding provider request failed");
    const payload = await response.json() as { status?: string; results?: GoogleGeocodeResult[] };
    if (payload.status !== "OK" || !Array.isArray(payload.results)) {
      const message = payload.status === "ZERO_RESULTS"
        ? "We could not identify an address here. Please enter your PIN code manually."
        : "We could not look up this address right now. Please enter your PIN code manually.";
      return NextResponse.json({ error: message }, { status: 422, headers: { "Cache-Control": "no-store" } });
    }

    for (const result of payload.results) {
      const parts = result.address_components ?? [];
      const country = parts.find((entry) => entry.types?.includes("country"))?.short_name;
      const postalCode = component(parts, "postal_code");
      if (country !== "IN" || !/^\d{6}$/.test(postalCode)) continue;

      const locality = component(parts, "locality", "postal_town", "sublocality_level_1", "sublocality", "administrative_area_level_3");
      const city = component(parts, "locality", "postal_town", "administrative_area_level_2");
      const state = component(parts, "administrative_area_level_1");
      if (!locality || !city || !state) continue;

      return NextResponse.json({
        location: {
          formatted_address: result.formatted_address ?? "",
          locality,
          city,
          state,
          postal_code: postalCode,
          country: "India",
        },
      }, { headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({ error: "We could not verify a six-digit Indian PIN code for this location. Please enter your PIN code manually." }, { status: 422, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Location lookup failed. Please try again or enter your PIN code manually." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
