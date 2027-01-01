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
    const { lat, lng, keyword: rawKeyword } = event.queryStringParameters || {};
    if (!lat || !lng) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: "Missing lat/lng" }),
      };
    }

    const keyword =
      typeof rawKeyword === "string" ? rawKeyword.trim().slice(0, 60) : "";

    const searchParams = new URLSearchParams({
      location: `${lat},${lng}`,
      radius: "3000",
      type: "restaurant",
      key: process.env.GOOGLE_PLACE_API_KEY,
    });

    if (keyword) {
      searchParams.set("keyword", keyword);
    }

    const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?${searchParams.toString()}`;

    const response = await fetch(url);
    const data = await response.json();

    if (data.status === "ZERO_RESULTS") {
      const message = keyword
        ? `No "${keyword}" restaurants found nearby. Try another type or leave it on Any.`
        : "No restaurant found nearby...";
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

    if (!data.results || data.results.length === 0) {
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ message: "No restaurant found nearby..." }),
      };
    }

    const randomPlace =
      data.results[Math.floor(Math.random() * data.results.length)];

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify(formatPlaceResponse(randomPlace)),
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
