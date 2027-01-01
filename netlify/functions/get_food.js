const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://whatthefork.netlify.app",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const IGNORED_PLACE_TYPES = new Set([
  "point_of_interest",
  "establishment",
  "food",
  "restaurant",
]);

const BAYESIAN_PRIOR_RATING = 3.8;
const BAYESIAN_MIN_REVIEWS = 30;
const MAX_EXCLUDED_IDS = 20;

function formatPlaceTypes(types = []) {
  return types
    .filter((type) => !IGNORED_PLACE_TYPES.has(type))
    .slice(0, 3)
    .map((type) =>
      type
        .split("_")
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" "),
    );
}

function buildGoogleMapsUrl(place) {
  const { lat, lng } = place.geometry.location;
  const params = new URLSearchParams({
    api: "1",
    query: `${lat},${lng}`,
  });

  if (place.place_id) {
    params.set("query_place_id", place.place_id);
  }

  return `https://www.google.com/maps/search/?${params.toString()}`;
}

function formatPlaceResponse(place) {
  return {
    placeId: place.place_id || null,
    name: place.name,
    address: place.vicinity || "",
    rating: typeof place.rating === "number" ? place.rating : null,
    userRatingsTotal:
      typeof place.user_ratings_total === "number"
        ? place.user_ratings_total
        : 0,
    priceLevel:
      typeof place.price_level === "number" ? place.price_level : null,
    openNow:
      typeof place.opening_hours?.open_now === "boolean"
        ? place.opening_hours.open_now
        : null,
    businessStatus: place.business_status || null,
    types: formatPlaceTypes(place.types),
    location: place.geometry.location,
    googleMapsUrl: buildGoogleMapsUrl(place),
  };
}

function calculateDistanceKm(from, to) {
  const earthRadiusKm = 6371;
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(deltaLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function parseExcludedPlaceIds(rawExclude) {
  if (typeof rawExclude !== "string" || !rawExclude.trim()) {
    return new Set();
  }

  return new Set(
    rawExclude
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, MAX_EXCLUDED_IDS),
  );
}

function computePlaceWeight(place, userLocation) {
  const rating =
    typeof place.rating === "number" ? place.rating : BAYESIAN_PRIOR_RATING;
  const reviewCount =
    typeof place.user_ratings_total === "number" ? place.user_ratings_total : 0;

  // Bayesian average prevents a 5.0 with 2 reviews from dominating well-reviewed spots
  const adjustedRating =
    (reviewCount / (reviewCount + BAYESIAN_MIN_REVIEWS)) * rating +
    (BAYESIAN_MIN_REVIEWS / (reviewCount + BAYESIAN_MIN_REVIEWS)) *
      BAYESIAN_PRIOR_RATING;
  const ratingWeight = (adjustedRating / 3.5) ** 3;

  const placeLocation = place.geometry?.location;
  const distanceKm =
    placeLocation &&
    typeof placeLocation.lat === "number" &&
    typeof placeLocation.lng === "number"
      ? calculateDistanceKm(userLocation, placeLocation)
      : 1.5;
  const distanceWeight = 1 / (1 + distanceKm / 2);

  let openWeight = 1;
  if (place.opening_hours?.open_now === true) {
    openWeight = 1.25;
  } else if (place.opening_hours?.open_now === false) {
    openWeight = 0.35;
  }

  return Math.max(0.05, ratingWeight * distanceWeight * openWeight);
}

function pickWeightedPlace(places, userLocation) {
  const weights = places.map((place) =>
    computePlaceWeight(place, userLocation),
  );
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let threshold = Math.random() * totalWeight;

  for (let i = 0; i < places.length; i += 1) {
    threshold -= weights[i];
    if (threshold <= 0) {
      return places[i];
    }
  }

  return places[places.length - 1];
}

export async function handler(event) {
  // Handle preflight OPTIONS request
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: "OK",
    };
  }

  if (event.httpMethod !== "GET") {
    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  try {
    const {
      lat: rawLat,
      lng: rawLng,
      keyword: rawKeyword,
      exclude: rawExclude,
      openNow: rawOpenNow,
    } = event.queryStringParameters || {};

    const lat = Number.parseFloat(rawLat);
    const lng = Number.parseFloat(rawLng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: "Missing or invalid lat/lng" }),
      };
    }

    const keyword =
      typeof rawKeyword === "string" ? rawKeyword.trim().slice(0, 60) : "";
    const openNowOnly = rawOpenNow === "true";
    const excludedPlaceIds = parseExcludedPlaceIds(rawExclude);

    const searchParams = new URLSearchParams({
      location: `${lat},${lng}`,
      radius: "3000",
      type: "restaurant",
      key: process.env.GOOGLE_PLACE_API_KEY,
    });

    if (keyword) {
      searchParams.set("keyword", keyword);
    }

    if (openNowOnly) {
      searchParams.set("opennow", "true");
    }

    const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?${searchParams.toString()}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.status === "ZERO_RESULTS") {
      const message = keyword
        ? `No "${keyword}" restaurants found nearby. Try another type or leave it on Any.`
        : "No matching restaurants found nearby.";
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ message }),
      };
    }

    if (data.status !== "OK") {
      console.error("Places API error:", data.status, data.error_message);
      return {
        statusCode: 502,
        headers: CORS_HEADERS,
        body: JSON.stringify({ message: `Places API error: ${data.status}` }),
      };
    }

    const operationalPlaces = (data.results || []).filter(
      (place) =>
        !place.business_status || place.business_status === "OPERATIONAL",
    );

    if (operationalPlaces.length === 0) {
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ message: "No open restaurants found nearby." }),
      };
    }

    const freshPlaces = operationalPlaces.filter(
      (place) => !place.place_id || !excludedPlaceIds.has(place.place_id),
    );
    const candidatePool =
      freshPlaces.length > 0 ? freshPlaces : operationalPlaces;

    const pickedPlace = pickWeightedPlace(candidatePool, { lat, lng });

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify(formatPlaceResponse(pickedPlace)),
    };
  } catch (err) {
    console.error(err);
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: "Server error" }),
    };
  }
}
